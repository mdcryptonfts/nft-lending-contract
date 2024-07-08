#pragma once

// constructs an `active` permission object to pass to an inline action
inline eosio::permission_level lending::active_perm() {
  return eosio::permission_level{ _self, "active"_n };
}

/**
 * updates the treasuries `balance` row when fees are collected
 * 
 * @param amount - `int64_t` lsWAX amount collected in fees
 */

void lending::add_to_treasury(const int64_t& amount, global& g){
  balances bal        = get_balance( g.treasury_wallet );
  bal.balance.amount  += amount;

  set_balance( bal );
  log_balances( {bal} );
}

/**
 * calculates how much of an asset belongs to a percentage
 * 
 * @param quantity - `int64_t` amount of the asset to calculate a share of
 * @param percentage - `uint64_t` percentage to calculate, scaled by 1e6
 * 
 * @return `int64_t` - the calculated output value
 */

int64_t lending::calculate_asset_share(const int64_t& quantity, const uint64_t& percentage) {

  if (quantity <= 0) return 0;

  return mulDiv( uint64_t(quantity), percentage, SCALE_FACTOR_1E8 );
}

/**
 * calculates the interest rate per second for a loan
 * 
 * @param price - the listing price of the loan
 * @param rate_1e6 - the 1e6 scaled APR for the loan
 * 
 * @return uint128_t - the calculate interest rate per second, scaled by 1e18
 */

uint128_t lending::calculate_interest_rate(const asset& price, const uint64_t& rate_1e6){

  const uint128_t yearly_interest = mulDiv128(  uint128_t(price.amount), 
                                                uint128_t(rate_1e6), 
                                                SCALE_FACTOR_1E8 
                                                );

  return mulDiv128( yearly_interest, SCALE_FACTOR_1E18, uint128_t(days_to_seconds(365)) );
}

/** 
 * converts WAX amount to its underlying lsWAX value
 * 
 * @param quantity - int64_t WAX amount to convert
 * @param g - `global` singleton from `fusion` namespace
 * 
 * @return int64_t - underlying lsWAX value of WAX quantity
 */

int64_t lending::calculate_lswax_output(const int64_t& quantity, fusion::global& g){
    if ( g.liquified_swax.amount == g.swax_currently_backing_lswax.amount ) {
        return quantity;
    } else {
        return mulDiv( uint64_t(g.liquified_swax.amount), uint64_t(quantity), uint128_t(g.swax_currently_backing_lswax.amount) );
    }
} 

/** 
 * converts lsWAX amount to its underlying wax value
 * 
 * @param quantity - int64_t lsWAX amount to convert
 * @param g - `global` singleton from `fusion` namespace
 * 
 * @return int64_t - underlying wax value of lsWAX quantity
 */

int64_t lending::calculate_wax_output(const int64_t& quantity, fusion::global& g){
  return mulDiv( uint64_t(g.swax_currently_backing_lswax.amount), uint64_t(quantity), uint128_t(g.liquified_swax.amount) );
} 

inline uint64_t lending::days_to_seconds(const uint64_t& days) {
  return SECONDS_PER_DAY * days;
}

/**
 * erases a row from the `offers` table
 * 
 * @param listing_id - the id of the listing that the offer is tied to
 * @param borrower - the wallet address that made the offer
 */

void lending::erase_offer(const uint64_t& listing_id, const name& borrower){
  offers_table offers_t = offers_table( _self, listing_id );
  auto itr = offers_t.require_find( borrower.value, "offer not found" );
  offers_t.erase( itr );   
}

/**
 * retrieves a row from the `balances` table
 * 
 * @param owner - the wallet address to get the balance of
 * 
 * @return - dereferenced iterator with the `balance` data, so it can be modified later
 */

balances lending::get_balance(const name& owner){
  auto itr = balances_t.require_find( owner.value, "balance not found" );
  return *itr;
}

/**
 * retrieves a row from the `listings` table
 * 
 * @param listing_id - the id of the listing to fetch
 * 
 * @return - dereferenced iterator with the `loan` data, so it can be modified later
 */

listings lending::get_listing(const uint64_t& listing_id){
  auto itr = listings_t.require_find( listing_id, "listing ID not found" );
  return *itr;
}

/**
 * retrieves a row from the `offers` table
 * 
 * @param listing_id - the id of the listing that the offer is tied to
 * @param borrower - the wallet address that made the offer
 * 
 * @return - dereferenced iterator with the `offer` data, so it can be modified later
 */

offers lending::get_offer(const uint64_t& listing_id, const name& borrower){
  offers_table offers_t = offers_table( _self, listing_id );
  auto itr = offers_t.require_find( borrower.value, "offer not found" );
  return *itr;    
}

/**
 * calculates the LTV (health_factor) for a `loan` or `offer`
 * 
 * Note: 1e6 scaling does result in a small cushion, so it's possible
 * that a borrower's health factor could be 80.00000001 % for example,
 * and show as 80.000000%. This is considered acceptable as it doesn't pose
 * any risk, and gives users a very small extra window to add collateral.
 * 
 * @param price - `asset` price of the listing or offer
 * @param collateral - the amount of collateral currently held in the `offer` or `loan`
 * @param accrued_interest - the amount of interest currently owed on a `loan`, scaled by 1e18
 * @param g - `global` singleton
 * 
 * @return uint64_t - health_factor scaled by 1e6
 */

uint64_t lending::health_factor(const asset& price, const asset& collateral, const uint128_t& accrued_interest, const global& g){

  fusion::global fs = fusion_state_s.get();

  const int64_t     user_wax_value  = calculate_wax_output( collateral.amount, fs );
  const uint128_t   interest        = safecast::div( accrued_interest, SCALE_FACTOR_1E18 );
  const int64_t     total_borrowed  = safecast::add( price.amount, safecast::safe_cast<int64_t>(interest) );
  const uint128_t   health_128      = mulDiv128( uint128_t(total_borrowed), SCALE_FACTOR_1E8, uint128_t(user_wax_value) );

  return safecast::safe_cast<uint64_t>(health_128);
}

/**
 * converts the WAX interest owed on a loan to as lsWAX `asset`
 * 
 * @param loan - `listings` struct with the loan data
 * 
 * @return asset - lsWAX amount owed as interest on the loan
 */

asset lending::interest_as_lswax(const listings& loan){

  fusion::global fs = fusion_state_s.get();

  const uint128_t   interest        = safecast::div( loan.accrued_interest_1e18, SCALE_FACTOR_1E18 );
  const int64_t     lswax_owed      = calculate_lswax_output( safecast::safe_cast<int64_t>(interest), fs );

  return asset( lswax_owed, LSWAX_SYMBOL );
}

/**
 * pays out a repaid loan and resets its state so it can be borrowed from again
 * 
 * NOTE: When finalizing, all accrued interest (up to the borrower's full collateral)
 * will be used to repay the loan. It is expected that the buyer will almost always
 * be able to get back (at minimum) the original listing price, because liquidators
 * have an incentive to make sure loans never reach that stage. If for some reason
 * a loan's interest does eat away at a lot of collateral, it may make more sense
 * for the borrower to just default on the loan (keep the NFTs) instead.
 * 
 * @param loan - `listings` struct with the loan data
 * @param lender - `balances` struct with loan creator's balance
 * @param borrower - `balances` struct with loan borrower's balanace
 * @param g - global singleton
 */

void lending::internal_finalize_listing(listings& loan, balances& lender, balances& borrower, global& g){

  asset lswax_owed    = interest_as_lswax( loan );

  if( lswax_owed > ZERO_LSWAX ){

    int64_t amount_to_debit   = std::min( lswax_owed.amount, loan.borrower_balance.amount );
    int64_t treasury_share    = calculate_asset_share( amount_to_debit, g.treasury_interest_share_1e6 );
    int64_t lender_share      = safecast::sub( amount_to_debit, treasury_share );

    lender.balance.amount         += lender_share;
    loan.borrower_balance.amount  -= amount_to_debit;
    add_to_treasury( treasury_share, g );
  }

  borrower.balance        += loan.borrower_balance;
  borrower.loans_repaid   ++;

  loan.borrower_balance       = ZERO_LSWAX;
  loan.borrower               = ""_n;
  loan.accrued_interest_1e18  = 0;
  loan.status                 = uint8_t( DEPOSIT_MADE );

  set_balance( lender );
  set_balance( borrower );
  set_listing( loan );
  log_balances( {lender, borrower} );
  log_listings( {loan} );
}

/**
 * allows a loan creator to foreclose their loan if the health factor is bad
 * 
 * NOTE: Foreclosures differ from normal liquidations, as the `liquidator` is 
 * the loan creator. Instead of a liquidator splitting the penalty with the 
 * protocol, the penalty fee is added to the loan's interest. Treasury share
 * of the liquidation is treated the same as normal interest in this case,
 * i.e. split 95/5 instead of 50/50 (depending on global state)
 * 
 * @param loan - `listings` struct containing the loan data
 * @param lender - `balances` struct containing the loan creator's balance
 * @param borrower - `balances` struct containing the loan borrower's balance
 * @param g - global singleton with current state
 */

void lending::internal_foreclose_listing(listings& loan, balances& lender, balances& borrower, global& g){

  fusion::global  fs        = fusion_state_s.get();
  balances        treasury  = get_balance( g.treasury_wallet );

  int64_t initial_loan_value    =   calculate_lswax_output( loan.listing_price.amount, fs );
  lender.balance.amount         +=  initial_loan_value;
  loan.borrower_balance.amount  -=  initial_loan_value;

  asset   lswax_owed  = interest_as_lswax( loan );
  int64_t penalty     = calculate_asset_share( initial_loan_value, g.liquidation_fee_1e6 );

  if( lswax_owed > ZERO_LSWAX || penalty > 0 ){

    int64_t max_interest              =   safecast::add( lswax_owed.amount, penalty );
    int64_t actual_interest           =   std::min( max_interest, loan.borrower_balance.amount );
    int64_t treasury_interest_share   =   calculate_asset_share( actual_interest, g.treasury_interest_share_1e6 );
    int64_t lender_interest_share     =   safecast::sub( actual_interest, treasury_interest_share );
    lender.balance.amount             +=  lender_interest_share;
    treasury.balance.amount           +=  treasury_interest_share;
    loan.borrower_balance.amount      -=  actual_interest;

  }

  borrower.balance            += loan.borrower_balance;
  borrower.loans_liquidated   ++;

  loan.borrower_balance       = ZERO_LSWAX;
  loan.borrower               = ""_n;
  loan.accrued_interest_1e18  = 0;
  loan.status                 = uint8_t( LIQUIDATED );

  set_balance( lender );
  set_balance( borrower );
  set_balance( treasury );
  set_listing( loan );

  log_balances( {lender, borrower, treasury} );
  log_listings( {loan} );  
}

/**
 * allows a third party to liquidate someone's loan if the health factor is bad
 * 
 * NOTE: Liquidators receive a share of the liquidation fee, the remaining amount
 * goes to the protocol treasury. Interest owed on the loan has a higher priority
 * than the liquidation fee, so interest is paid out first. If the borrower has 
 * collateral left after the interest is paid, then the liquidation fee will be 
 * applied.
 * 
 * This incentivizes liquidators to act in a timely fashion to ensure that they
 * always get the max possible reward.
 * 
 * @param loan - `listings` struct containing the loan data
 * @param lender - `balances` struct containing the loan creator's balance
 * @param borrower - `balances` struct containing the loan borrower's balance
 * @param liquidator - `balances` struct containing the liquidator's balance
 * @param g - global singleton with current state
 */

void lending::internal_liquidate_listing(listings& loan, balances& lender, balances& borrower, balances& liquidator, global& g){

  fusion::global  fs        = fusion_state_s.get();
  balances        treasury  = get_balance( g.treasury_wallet );

  int64_t initial_loan_value    =   calculate_lswax_output( loan.listing_price.amount, fs );
  lender.balance.amount         +=  initial_loan_value;
  loan.borrower_balance.amount  -=  initial_loan_value;

  asset   lswax_owed    = interest_as_lswax( loan );
  int64_t max_penalty   = calculate_asset_share( initial_loan_value, g.liquidation_fee_1e6 );

  if( loan.borrower_balance > ZERO_LSWAX && lswax_owed > ZERO_LSWAX ){

    int64_t interest                  =   std::min( lswax_owed.amount, loan.borrower_balance.amount );
    int64_t treasury_interest_share   =   calculate_asset_share( interest, g.treasury_interest_share_1e6 );
    int64_t lender_interest_share     =   safecast::sub( interest, treasury_interest_share );
    lender.balance.amount             +=  lender_interest_share;
    treasury.balance.amount           +=  treasury_interest_share;
    loan.borrower_balance.amount      -=  interest;

  }

  if( loan.borrower_balance > ZERO_LSWAX && max_penalty > 0 ){

    int64_t actual_penalty            = std::min( max_penalty, loan.borrower_balance.amount );
    int64_t liquidator_penalty_share  = calculate_asset_share( actual_penalty, g.liquidator_share_1e6 );
    int64_t treasury_penalty_share    = safecast::sub( actual_penalty, liquidator_penalty_share );

    loan.borrower_balance.amount  -= actual_penalty;
    liquidator.balance.amount     += liquidator_penalty_share;
    treasury.balance.amount       += treasury_penalty_share;
  }  

  borrower.balance            += loan.borrower_balance;
  borrower.loans_liquidated   ++;

  loan.borrower_balance       = ZERO_LSWAX;
  loan.borrower               = ""_n;
  loan.accrued_interest_1e18  = 0;
  loan.status                 = uint8_t( LIQUIDATED );

  set_balance( lender );
  set_balance( borrower );
  set_balance( liquidator );
  set_balance( treasury );
  set_listing( loan );

  log_balances( {lender, borrower, liquidator, treasury} );
  log_listings( {loan} );  
}

/**
 * checks if a `user` is an admin in the `global` singleton
 * 
 * @param g - `global` singleton`
 * @param user - wallet address of the `user` to check
 * 
 * @return bool - whether or not the user is an admin
 */

bool lending::is_admin(global& g, const name& user)
{
  if ( std::find( g.admin_wallets.begin(), g.admin_wallets.end(), user ) != g.admin_wallets.end() ) {
    return true;
  }
  return false;
}

inline uint64_t lending::now(){
  return current_time_point().sec_since_epoch();
}

/**
 * calculates how much interest is owed on a loan since its `last_update_time`
 * 
 * @param loan - a `listings` struct with the loan details
 * 
 * @return a `uint128_t` of WAX owed, scaled by 1e18
 */

uint128_t lending::owed(const listings& loan){

  if( loan.interest_per_second_1e18 == 0 || loan.last_update_time >= now() ) return 0;

  uint64_t seconds_elapsed = now() - loan.last_update_time;
  return safecast::mul( loan.interest_per_second_1e18, uint128_t(seconds_elapsed) );
}

std::vector<std::string> lending::parse_memo(std::string memo) {
  std::string delim = "|";
  std::vector<std::string> words{};
  size_t pos = 0;
  while ((pos = memo.find(delim)) != std::string::npos) {
    words.push_back(memo.substr(0, pos));
    memo.erase(0, pos + delim.length());
  }
  return words;
}

/**
 * modifies a row in the `balances` table
 * 
 * @param balance - `balances` struct containing the `user` data
 */

void lending::set_balance(const balances& balance){
  auto itr = balances_t.require_find( balance.owner.value, "balance not found" );
  
  balances_t.modify(itr, same_payer, [&](auto &_bal){
      _bal.owner              = balance.owner;
      _bal.balance            = balance.balance;
      _bal.loans_repaid       = balance.loans_repaid;
      _bal.loans_liquidated   = balance.loans_liquidated;
  });
}

/**
 * modifies a row in the `listings` table
 * 
 * @param listing - `listings` struct containing the `listing` data
 */

void lending::set_listing(const listings& listing){
  auto itr = listings_t.require_find( listing.listing_id, "listing not found" );
  
  listings_t.modify(itr, same_payer, [&](auto &_listing){
      _listing.borrower                   = listing.borrower;
      _listing.interest_rate_1e6          = listing.interest_rate_1e6;
      _listing.listing_price              = listing.listing_price;
      _listing.last_update_time           = now();
      _listing.status                     = listing.status;
      _listing.asset_ids                  = listing.asset_ids;
      _listing.assets_to_assert           = listing.assets_to_assert;
      _listing.is_whitelisted             = listing.is_whitelisted;
      _listing.whitelisted_wallets        = listing.whitelisted_wallets;
      _listing.borrower                   = listing.borrower;
      _listing.borrower_balance           = listing.borrower_balance;
      _listing.interest_per_second_1e18   = listing.interest_per_second_1e18;
      _listing.accrued_interest_1e18      = listing.accrued_interest_1e18;
  });
}

/**
 * modifies a row in the `offers` table
 * 
 * @param offer - `offers` struct containing the `offer` data
 * @param listing_id - uint64_t of the listing the offer applies to
 */

void lending::set_offer(const offers& offer, const uint64_t& listing_id){
  offers_table offers_t = offers_table( _self, listing_id );
  auto itr = offers_t.require_find( offer.borrower.value, "offer not found" );
  
  offers_t.modify(itr, same_payer, [&](auto &_offer){
    _offer.borrower_balance   = offer.borrower_balance;
    _offer.status             = offer.status;
  });
}

bool lending::token_exists(const extended_symbol& token) {
  stat_table stat_t = stat_table( token.get_contract(), token.get_symbol().code().raw() );
  auto itr = stat_t.find( token.get_symbol().code().raw() );
  return itr != stat_t.end() && itr->max_supply.symbol.precision() == token.get_symbol().precision();
}

/**
 * calls an inline action that transfers NFTs to `user`
 * 
 * @param user - the wallet address to sent the `asset_ids` to
 * @param asset_ids - vector of NFTs to send
 * @param memo - string containing the transfer memo
 */

void lending::transfer_nfts(const name& user, const vector<uint64_t>& asset_ids, const std::string& memo){
  action(
    active_perm(),
    ATOMICASSETS_CONTRACT,
    "transfer"_n,
    std::tuple{ _self, user, asset_ids, memo }
  ).send();
}

/**
 * calls an inline action that transfers fungible tokens to `user`
 * 
 * @param user - the wallet address to sent the `amount_to_send` to
 * @param amount_to_send - `asset` to send to the `user`
 * @param contract - `name` of the token contract that the `transfer` action exists on
 * @param memo - string containing the transfer memo
 */

void lending::transfer_tokens(const name& user, const asset& amount_to_send, const name& contract, const std::string& memo){
  action(active_perm(), contract, "transfer"_n, std::tuple{ get_self(), user, amount_to_send, memo}).send();
}

/**
 * calculates the pending interest owed on a loan
 * 
 * then applies the amount to the loans accrued_interest
 * 
 * @param loan - `listings` struct with the data for the `loan`
 */

void lending::update_loan(listings& loan){
  loan.accrued_interest_1e18 = safecast::add( loan.accrued_interest_1e18, owed( loan ) );
  loan.last_update_time = now();
}

/**
 * converts a whole number of WAX to a scaled by precision(8) asset
 * 
 * passing `1` will result in an output of `asset(100000000, WAX_SYMBOL)`
 * 
 * @param amount - the whole number of WAX to scale
 */

inline asset lending::wax_asset(const int64_t& amount){
  const int64_t scaled_amount = safecast::mul( amount, int64_t(SCALE_FACTOR_1E8) );
  return asset( scaled_amount, WAX_SYMBOL );
}
