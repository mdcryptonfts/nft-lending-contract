#pragma once

void lending::receive_nft_transfer(name owner, name receiver, vector<uint64_t>& ids, std::string memo){

    if( receiver != _self || owner == _self ) return;

    const name tkcontract = get_first_receiver();
    check( tkcontract == ATOMICASSETS_CONTRACT, "first receiver should be atomicassets" );

    global g = global_s.get(); 

    vector<std::string> memo_parts = parse_memo( memo );

    // deposit memo is used when lenders deposit their NFTs to "fund" a listing
    if( memo_parts[1] == "deposit" ){

        check( memo_parts.size() >= 3, "memo for deposit operation is incomplete" );
        const uint64_t listing_id = std::strtoull( memo_parts[2].c_str(), NULL, 0 );
        listings listing = get_listing( listing_id );

        check( listing.status == uint8_t( AWAITING_DEPOSIT ), "listing has already moved past the deposit stage" );
        check( listing.assets_to_assert.size() == ids.size(), "amount of NFTs sent does not match listing size" );
        
        atomicassets::assets_t assets = atomicassets::get_assets( _self );

        for(uint64_t& nft : ids){

            assets.require_find( nft, "one of the assets could not be located" );

            check(  std::find( listing.assets_to_assert.begin(), listing.assets_to_assert.end(), nft ) 
                    != listing.assets_to_assert.end(), "you deposited an NFT without asserting it" );
        }

        listing.assets_to_assert    = {};
        listing.asset_ids           = ids;
        listing.status              = uint8_t( DEPOSIT_MADE );
        set_listing( listing );

        log_listings( {listing} );

        return;
    }

    else if( memo_parts[1] == "return_borrowed_nfts" ){
        check( memo_parts.size() >= 3, "memo for return_borrowed_nfts operation is incomplete" );

        const uint64_t listing_id = std::strtoull( memo_parts[2].c_str(), NULL, 0 );
        listings loan = get_listing( listing_id );

        check( loan.status == uint8_t( BORROWED ), "assets can not be returned at this stage of a loan" );
        check( loan.borrower == owner, "only the borrower can return borrowed NFTs" );   
        check( loan.asset_ids.size() == ids.size(), "amount of NFTs sent does not match listing size" );

        atomicassets::assets_t assets = atomicassets::get_assets( _self );

        for(uint64_t& nft : ids){

            assets.require_find( nft, "one of the assets could not be located" );

            check(  std::find( loan.asset_ids.begin(), loan.asset_ids.end(), nft ) 
                    != loan.asset_ids.end(), "one of the NFTs doesn't match this loan" );
        }

        balances lender     = get_balance( loan.creator );
        balances borrower   = get_balance( loan.borrower );

        update_loan( loan );

        internal_finalize_listing( loan, lender, borrower, g );

        return;
    }   

    check(false, "unexpected memo");   

}

void lending::receive_token_transfer(name from, name to, eosio::asset quantity, std::string memo){

    const name tkcontract = get_first_receiver();

    if ( quantity.amount == 0 || from == _self || to != _self ) return;

    check( quantity.amount > 0, "must send a positive quantity" );
    check( quantity.amount <= MAX_ASSET_AMOUNT, "quantity too large" );   

    global g = global_s.get(); 

    std::vector<std::string> memo_parts = parse_memo( memo );

    // start_loan memo is used for adding collateral and borrowing from the loan in the same action
    if( memo_parts[1] == "start_loan" ){
        check( tkcontract == LSWAX_CONTRACT, "token does not match the expected contract" );
        check( memo_parts.size() >= 3, "memo for start_loan operation is incomplete" );

        // this is not needed in this transaction but has to be verified to avoid problems later
        check( balances_t.find( from.value ) != balances_t.end(), "you must call the registeruser action first" );

        const uint64_t listing_id = std::strtoull( memo_parts[2].c_str(), NULL, 0 );
        listings loan = get_listing( listing_id );

        check( loan.status == uint8_t( DEPOSIT_MADE ), "listing is not borrowable at this stage" );
        check( loan.creator != from, "you can not borrow your own listing" );

        if( loan.is_whitelisted ){
            check(  std::find( loan.whitelisted_wallets.begin(), loan.whitelisted_wallets.end(), from ) 
                    != loan.whitelisted_wallets.end(), "you are not whitelisted for this listing"
                );
        }   

        loan.borrower            =   from;
        loan.borrower_balance    +=  quantity;
        loan.status              =   uint8_t( BORROWED );

        check( health_factor( loan.listing_price, loan.borrower_balance, loan.accrued_interest_1e18, g ) <= g.max_ltv_1e6, "the LTV on this loan would be above the max health factor" );

        set_listing( loan );
        log_listings( {loan} );

        transfer_nfts( from, loan.asset_ids, std::string("borrowed NFTs from WaxDAO") );

        return;
    }    

    // fund_offer memo is used to add initial collateral to an offer
    else if( memo_parts[1] == "fund_offer" ){
        check( tkcontract == LSWAX_CONTRACT, "token does not match the expected contract" );
        check( memo_parts.size() >= 3, "memo for fund_offer operation is incomplete" );

        const uint64_t listing_id = std::strtoull( memo_parts[2].c_str(), NULL, 0 );
        
        offers offer = get_offer( listing_id, from );
        check( offer.status == uint8_t( OFFER_CREATED ), "offer can not be funded at this stage" );

        offer.borrower_balance      +=  quantity;
        offer.status                =   uint8_t( OFFER_FUNDED );

        check( health_factor( offer.price, offer.borrower_balance, 0, g ) <= g.max_ltv_1e6, "unacceptable health factor, add more collateral" );
        
        set_offer( offer, listing_id );
        log_offer( offer );

        return;
    }    

    // add_collateral memo is used for adding collateral to a user's lsWAX balance
    else if( memo_parts[1] == "add_collateral" ){
        check( tkcontract == LSWAX_CONTRACT, "token does not match the expected contract" );
        check( memo_parts.size() >= 3, "memo for add_collateral operation is incomplete" );

        const uint64_t listing_id = std::strtoull( memo_parts[2].c_str(), NULL, 0 );
        listings listing = get_listing( listing_id );

        check( listing.status == uint8_t( BORROWED ), "collateral can not be added at this stage of a loan" );
        check( listing.borrower == from, "only the borrower can add collateral" );      

        listing.borrower_balance    +=  quantity;

        update_loan( listing );
        set_listing( listing );
        log_listings( {listing} );
        return;
    }  

    check( false, "unexpected memo" );

}