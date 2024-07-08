#pragma once

using namespace std;
using namespace eosio;

struct [[eosio::table, eosio::contract(CONTRACT_NAME)]] global {

    vector<name>            admin_wallets;
    name                    treasury_wallet;
    uint64_t                minimum_interest_1e6;
    uint64_t                maximum_interest_1e6;
    uint64_t                liquidation_fee_1e6;
    uint64_t                liquidator_share_1e6;
    asset                   minimum_listing_price;
    asset                   maximum_listing_price;
    uint8_t                 max_assets_per_listing;
    uint64_t                max_ltv_1e6;
    uint64_t                liquidation_threshold_1e6;
    uint32_t                max_whitelist_size;
    uint64_t                treasury_interest_share_1e6;
    uint64_t                total_listings_created;
    uint64_t                total_offers_created;

    EOSLIB_SERIALIZE(global, (admin_wallets)
                             (treasury_wallet)
                             (minimum_interest_1e6)
                             (maximum_interest_1e6)
                             (liquidation_fee_1e6)
                             (liquidator_share_1e6)
                             (minimum_listing_price)
                             (maximum_listing_price)
                             (max_assets_per_listing)
                             (max_ltv_1e6)
                             (liquidation_threshold_1e6)
                             (max_whitelist_size)
                             (treasury_interest_share_1e6)
                             (total_listings_created)
                             (total_offers_created)
                    )
};
using global_singleton = eosio::singleton<"global"_n, global>;