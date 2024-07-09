#pragma once

#include "lending.hpp"
#include "functions.cpp"
#include "on_notify.cpp"
#include "safe.cpp"
#include "log.cpp"

//contractName: lending

ACTION lending::acceptoffer(const uint64_t& listing_id, const name& borrower, const asset& price, const uint64_t& interest_rate_1e6){
    global      g       = global_s.get();
    listings    loan    = get_listing( listing_id );
    offers      offer   = get_offer( listing_id, borrower );

    require_auth( loan.creator );
    check( offer.price == price, "offer price is not the price you specified" );
    check( offer.interest_rate_1e6 == interest_rate_1e6, "offer interest rate is not what you specified" );
    check( offer.status == uint8_t(OFFER_FUNDED), "offer needs to be in the FUNDED stage to accept it" );
    check( loan.status == uint8_t(DEPOSIT_MADE), "offer can not be accepted while loan is in this stage" );

    loan.status                     = uint8_t(BORROWED);
    loan.borrower                   = borrower;
    loan.collateral                 = offer.collateral;
    loan.listing_price              = offer.price;
    loan.interest_rate_1e6          = interest_rate_1e6;
    loan.accrued_interest_1e18      = 0;
    loan.interest_per_second_1e18   = calculate_interest_rate( price, interest_rate_1e6 );
    offer.status                    = uint8_t(OFFER_ACCEPTED);

    set_listing( loan );
    set_offer( offer, listing_id );
    log_listings( {loan} );
    log_offer( listing_id, offer );
    transfer_nfts( borrower, loan.asset_ids, std::string("accepted offer from WaxDAO peer to peer NFT lending protocol") );
}

ACTION lending::addadmin(const name& admin_to_add){
    require_auth( _self );
    check( is_account( admin_to_add ), "admin_to_add is not a wax account" );

    global g = global_s.get();

    check( std::find( g.admin_wallets.begin(), g.admin_wallets.end(), admin_to_add ) == g.admin_wallets.end(), ( admin_to_add.to_string() + " is already an admin" ).c_str() );
    
    g.admin_wallets.push_back( admin_to_add );
    global_s.set(g, _self);
}

ACTION lending::canceloffer(const uint64_t& listing_id, const name& borrower){

    offers offer = get_offer( listing_id, borrower );

    require_auth( offer.borrower );
    check( offer.status == uint8_t(OFFER_CREATED) || offer.status == uint8_t(OFFER_FUNDED), 
        "offer can not be cancelled in this stage" );

    offer.status            = uint8_t(OFFER_CANCELLED);
    asset collateral        = offer.collateral;
    offer.collateral        = ZERO_LSWAX;

    set_offer( offer, listing_id );
    log_offer( listing_id, offer );

    if( collateral > ZERO_LSWAX ){
        transfer_tokens( borrower, collateral, LSWAX_CONTRACT, std::string("cancelled offer on WaxDAO peer to peer NFT lending protocol") );
    }

    erase_offer( listing_id, borrower );
}

/**
 * allows a lender to collect fees from listings
 * 
 * Note: this action doesn't actually transfer fees to the lender.
 * It processes the loans that they pass to the action, and applies 
 * any pending interest to their `balance`. Lenders can call the
 * `withdraw` action after calling this one, to have the fees
 * transferred to their wallet
 */

ACTION lending::claimfees(const name& lender, const vector<uint64_t>& listing_ids){
    require_auth( lender );
    global g = global_s.get();

    balances lender_balance     = get_balance( lender );
    balances treasury_balance   = get_balance( g.treasury_wallet );

    vector<listings> loans {};

    for(auto& l : listing_ids){
        listings loan = get_listing( l );

        check( loan.creator == lender, "only the loan creator can claim fees" );
        check( loan.status == uint8_t(BORROWED), "loan must be in the BORROWED phase to claim fees" );

        update_loan( loan );

        asset lswax_owed    = interest_as_lswax( loan );

        if( lswax_owed > ZERO_LSWAX ){

            int64_t amount_to_debit   = std::min( lswax_owed.amount, loan.collateral.amount );
            int64_t treasury_share    = calculate_asset_share( amount_to_debit, g.treasury_interest_share_1e6 );
            int64_t lender_share      = safecast::sub( amount_to_debit, treasury_share );

            treasury_balance.balance.amount     += treasury_share;
            lender_balance.balance.amount       += lender_share;
            loan.collateral.amount              -= amount_to_debit;
            loan.accrued_interest_1e18          =  0;
        }

        set_listing( loan );
        loans.push_back( loan );
    }

    set_balance( treasury_balance );
    set_balance( lender_balance );

    log_balances( {lender_balance, treasury_balance} );
    log_listings( loans );
}

ACTION lending::eraseloan(const uint64_t& listing_id){
    listings loan = get_listing( listing_id );
    require_auth( loan.creator );

    check( loan.status == uint8_t( AWAITING_DEPOSIT ) || loan.status == uint8_t( DEPOSIT_MADE ),
            "loan can not be cancelled at this stage" );

    // sanity check
    check( loan.collateral == ZERO_LSWAX, "borrowers balance should be 0" );

    if( loan.asset_ids.size() > 0 ){
        transfer_nfts( loan.creator, loan.asset_ids, std::string("cancelled loan") );
    }

    auto itr = listings_t.require_find( listing_id, "loan not found" );
    listings_t.erase( itr );
}

ACTION lending::foreclose(const uint64_t& listing_id){

    global      g       = global_s.get();
    listings    loan    = get_listing( listing_id );

    require_auth( loan.creator );

    check( loan.status == uint8_t( BORROWED ), "loan is not in a stage where it can be foreclosed" );

    balances borrower_balance   = get_balance( loan.borrower );
    balances lender_balance     = get_balance( loan.creator );

    update_loan( loan );

    check( health_factor( loan.listing_price, loan.collateral, loan.accrued_interest_1e18, g ) >= g.liquidation_threshold_1e6, "the health factor on this loan is still ok" );

    internal_foreclose_listing( loan, lender_balance, borrower_balance, g );
}

ACTION lending::init(){
    require_auth( _self );
    check( !global_s.exists(), "global singleton already exists" );

    global g{};
    g.admin_wallets               = ADMIN_WALLETS;
    g.treasury_wallet             = TREASURY_WALLET;
    g.minimum_interest_1e6        = SCALE_FACTOR_1E6;         // 1%
    g.maximum_interest_1e6        = SCALE_FACTOR_1E8;         // 100%
    g.liquidation_fee_1e6         = 5 * SCALE_FACTOR_1E6;     // 5%
    g.liquidator_share_1e6        = 50 * SCALE_FACTOR_1E6;    // 50%
    g.minimum_listing_price       = wax_asset(1);             // 1 WAX
    g.maximum_listing_price       = wax_asset(10000000);      // 10 million WAX
    g.max_assets_per_listing      = 50;
    g.max_ltv_1e6                 = 80 * SCALE_FACTOR_1E6;    // 80%
    g.liquidation_threshold_1e6   = 95 * SCALE_FACTOR_1E6;    // 95%
    g.max_whitelist_size          = 500;
    g.treasury_interest_share_1e6 = 5 * SCALE_FACTOR_1E6;     // 5%
    g.total_listings_created      = 0;
    g.total_offers_created        = 0;
    global_s.set(g, _self);

    balances_t.emplace(_self, [&](auto &_bal){
        _bal.owner              = TREASURY_WALLET;
        _bal.balance            = ZERO_LSWAX;
        _bal.loans_repaid       = 0;
        _bal.loans_liquidated   = 0;
    });

    balances treasury = get_balance( TREASURY_WALLET );
    log_balances( {treasury} );
}


ACTION lending::liquidate(const name& liquidator, const uint64_t& listing_id){
    require_auth( liquidator );

    global      g       = global_s.get();
    listings    loan    = get_listing( listing_id );

    check( loan.status == uint8_t( BORROWED ), "loan is not in a stage where it can be liquidated" );
    check( loan.borrower != liquidator && loan.creator != liquidator, "you can not liquidate your own loan" );

    balances liquidator_balance = get_balance( liquidator );
    balances borrower_balance   = get_balance( loan.borrower );
    balances lender_balance     = get_balance( loan.creator );

    update_loan( loan );

    check( health_factor( loan.listing_price, loan.collateral, loan.accrued_interest_1e18, g ) >= g.liquidation_threshold_1e6, "the health factor on this loan is still ok" );

    internal_liquidate_listing( loan, lender_balance, borrower_balance, liquidator_balance, g );
}

ACTION lending::makeoffer(  const name&             borrower,
                            const uint64_t&         listing_id, 
                            const uint64_t&         interest_rate_1e6,
                            const asset&            price
                            )
{
    require_auth( borrower );

    global      g       = global_s.get();
    listings    loan    = get_listing( listing_id );

    check( loan.status == uint8_t( DEPOSIT_MADE ), "offer can not be made when the loan is in this stage" );
    check( loan.creator != borrower, "you can not make an offer on your own listing" );

    if( interest_rate_1e6 < g.minimum_interest_1e6 ){
        check( false, 
            ( "minimum interest rate is " + std::to_string( g.minimum_interest_1e6 ) ).c_str() );
    }

    if( interest_rate_1e6 > g.maximum_interest_1e6 ){
        check( false, 
            ( "maximum interest rate is " + std::to_string( g.maximum_interest_1e6 ) ).c_str() );
    }

    if( price < g.minimum_listing_price ){
        check( false, 
            ( "minimum listing price is " + g.minimum_listing_price.to_string() ).c_str() );
    }

    if( price > g.maximum_listing_price ){
        check( false, 
            ( "maximum listing price is " + g.maximum_listing_price.to_string() ).c_str() );
    }

    offers_table offers_t = offers_table( _self, listing_id );
    check( offers_t.find( borrower.value ) == offers_t.end(), "you have to cancel your previous offer first" );

    offers_t.emplace(borrower, [&](auto &_offer){
      _offer.borrower           = borrower;
      _offer.collateral         = ZERO_LSWAX;
      _offer.price              = price;
      _offer.interest_rate_1e6  = interest_rate_1e6;
      _offer.status             = uint8_t( OFFER_CREATED );
    });

    g.total_offers_created ++;
    global_s.set(g, _self);

    offers offer = get_offer( listing_id, borrower );
    log_offer( listing_id, offer );
}

/**
 * allows a lender to create a new listing
 * 
 * will open a row in the listings table, which the lender will pay RAM for.
 * will also open a row in the balances table for the lender, if it doesn't
 * exist yet.
 * 
 * @param creator - the wax address of the user creating the listing
 * @param interest_rate_1e6 - the percent of the listing price to charge yearly as interest
 * @param listing_price - the price in WAX that the lender accepts losing the NFT for
 * @param assets_to_assert - the asset IDs that will be lent if this listing is accepted
 * @param is_whitelisted - whether or not to require a whitelist for this listing
 * @param whitelisted_wallets - vector of wallet addresses that are whitelisted
 */

ACTION lending::newlisting( const name&                 creator, 
                            const uint64_t&             interest_rate_1e6,
                            const asset&                listing_price,
                            const vector<uint64_t>&     assets_to_assert,
                            const bool&                 is_whitelisted,
                            const vector<name>&         whitelisted_wallets
                            )
{
 
    require_auth( creator );
    global g = global_s.get();

    check( !utils::has_duplicates( assets_to_assert ), "assets_to_assert can not have duplicates" );

    check( assets_to_assert.size() > 0, "must include at least 1 asset ID" );

    if( assets_to_assert.size() > g.max_assets_per_listing ){
        check( false, 
            ( "max assets per listing is " + std::to_string( g.max_assets_per_listing ) ).c_str() );
    }

    if( interest_rate_1e6 < g.minimum_interest_1e6 ){
        check( false, 
            ( "minimum interest rate is " + std::to_string( g.minimum_interest_1e6 ) ).c_str() );
    }

    if( interest_rate_1e6 > g.maximum_interest_1e6 ){
        check( false, 
            ( "maximum interest rate is " + std::to_string( g.maximum_interest_1e6 ) ).c_str() );
    }

    if( listing_price < g.minimum_listing_price ){
        check( false, 
            ( "minimum listing price is " + g.minimum_listing_price.to_string() ).c_str() );
    }

    if( listing_price > g.maximum_listing_price ){
        check( false, 
            ( "maximum listing price is " + g.maximum_listing_price.to_string() ).c_str() );
    }

    if( is_whitelisted ){
        check( whitelisted_wallets.size() <= g.max_whitelist_size, "whitelist is too large" );
    }

    if( balances_t.find( creator.value ) == balances_t.end() ){
        balances_t.emplace(creator, [&](auto &_balance){
            _balance.owner                      = creator;
            _balance.balance                    = ZERO_LSWAX;
        });
    }

    const uint64_t loan_id = g.total_listings_created;

    listings_t.emplace(creator, [&](auto &_listing){
        _listing.listing_id                 = loan_id;
        _listing.creator                    = creator;
        _listing.interest_rate_1e6          = interest_rate_1e6;
        _listing.listing_price              = listing_price;
        _listing.status                     = uint8_t( AWAITING_DEPOSIT );
        _listing.assets_to_assert           = assets_to_assert;
        _listing.is_whitelisted             = is_whitelisted;
        _listing.whitelisted_wallets        = whitelisted_wallets;
        _listing.collateral                 = ZERO_LSWAX;
        _listing.interest_per_second_1e18   = calculate_interest_rate( listing_price, interest_rate_1e6 );
        _listing.accrued_interest_1e18      = 0;
        _listing.last_update_time           = now();
    });

    g.total_listings_created ++;
    global_s.set(g, _self);

    vector<logged_nft>  logged_nfts;

    atomicassets::assets_t assets           = atomicassets::get_assets( creator );
    atomicassets::config_s current_config   = atomicassets::config.get();   

    for(const uint64_t& nft : assets_to_assert){

        logged_nft nft_data;

        auto asset_itr      = assets.require_find( nft, "one of the assets could not be located" );
        auto backed_itr     = backed_t.find( nft );

        nft_data.asset_id           = nft;
        nft_data.collection_name    = asset_itr->collection_name;
        nft_data.schema_name        = asset_itr->schema_name;
        nft_data.template_id        = asset_itr->template_id;

        for(const asset& backed_token : asset_itr->backed_tokens){

            for (extended_symbol token : current_config.supported_tokens) {
                if (token.get_symbol() == backed_token.symbol) {
                    nft_data.atomic_backed_tokens.push_back( {backed_token, token.get_contract()} );
                    break;
                }
            }
        }

        if( backed_itr != backed_t.end() ){

            for(auto& backed_token : backed_itr->backed_tokens){
                nft_data.waxdao_backed_tokens.push_back( {backed_token.quantity, backed_token.token_contract} );
            }
        }

        logged_nfts.push_back( nft_data );
    }

    listings loan = get_listing( loan_id );

    log_new_loan( loan, logged_nfts );

}

/**
 * opens a `balance` row for `user` if it doesnt exist
 * 
 * @param user - wallet address of the user to register
 */

ACTION lending::registeruser(const name& user){
    require_auth( user );

    if( balances_t.find( user.value ) == balances_t.end() ){
        balances_t.emplace(user, [&](auto &_bal){
            _bal.owner      = user;
            _bal.balance    = ZERO_LSWAX;
        });
    }
}

ACTION lending::rejectoffer(const uint64_t& listing_id, const name& borrower){

    listings    loan    = get_listing( listing_id );
    offers      offer   = get_offer( listing_id, borrower );

    require_auth( loan.creator );
    check( offer.status == uint8_t(OFFER_FUNDED), "offer needs to be in the FUNDED stage to reject it" );

    offer.status = uint8_t(OFFER_REJECTED);

    set_offer( offer, listing_id );
    log_offer( listing_id, offer );
}

ACTION lending::setwhitelist(const uint64_t& listing_id, const bool& is_whitelisted, const vector<name>& whitelisted_wallets){
    global      g       = global_s.get();
    listings    loan    = get_listing( listing_id );

    require_auth( loan.creator );

    if( is_whitelisted ){
        check( whitelisted_wallets.size() <= g.max_whitelist_size, "whitelist is too large" );
    }

    loan.is_whitelisted = is_whitelisted;

    set_listing( loan );
    log_listings( {loan} );
}

ACTION lending::withdraw(const name& user){
    require_auth( user );
    balances bal = get_balance( user );

    check( bal.balance > ZERO_LSWAX, "you don't have anything to withdraw" );

    asset amount_to_send    = bal.balance;
    bal.balance             = ZERO_LSWAX;

    set_balance( bal );
    transfer_tokens( user, amount_to_send, LSWAX_CONTRACT, std::string("withdrawal from WaxDAO p2p NFT lending protocol") );
    log_balances( {bal} );
}