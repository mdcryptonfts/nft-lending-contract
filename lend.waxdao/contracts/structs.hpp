#pragma once

// For accessing token details on other contracts
struct [[eosio::table]] stat {
  eosio::asset      supply;
  eosio::asset      max_supply;
  eosio::name       issuer;

  uint64_t primary_key()const { return supply.symbol.code().raw(); }
};
typedef eosio::multi_index< "stat"_n, stat > stat_table;


struct logged_nft {
  uint64_t                  asset_id;
  name                      collection_name;
  name                      schema_name;
  int32_t                   template_id;
  vector<extended_asset>    atomic_backed_tokens;
  vector<extended_asset>    waxdao_backed_tokens;
};

// Scoped by _self
struct [[eosio::table, eosio::contract(CONTRACT_NAME)]] balances {
  name                owner;
  asset               balance;
  uint64_t            loans_repaid;
  uint64_t            loans_liquidated;

  uint64_t primary_key()const { return owner.value; }
};
using balances_table = eosio::multi_index<"balances"_n, balances>;

// Scoped by _self
struct [[eosio::table, eosio::contract(CONTRACT_NAME)]] listings {
  uint64_t            listing_id;
  name                creator;
  uint64_t            interest_rate_1e6;
  asset               listing_price;
  uint64_t            last_update_time;
  uint8_t             status;
  vector<uint64_t>    asset_ids;
  vector<uint64_t>    assets_to_assert;
  bool                is_whitelisted;
  vector<name>        whitelisted_wallets;

  name                borrower;
  asset               collateral;
  uint128_t           interest_per_second_1e18;
  uint128_t           accrued_interest_1e18;  

  uint64_t primary_key()const { return listing_id; }
};
using listings_table = eosio::multi_index<"listings"_n, listings>;

// Scoped by listing_id
struct [[eosio::table, eosio::contract(CONTRACT_NAME)]] offers {
  name                borrower;
  asset               collateral;
  asset               price;
  uint64_t            interest_rate_1e6;
  uint8_t             status;

  uint64_t primary_key()const { return borrower.value; }
};
using offers_table = eosio::multi_index<"offers"_n, offers>;