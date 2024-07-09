using namespace eosio;
using namespace std;

namespace fusion {

  struct [[eosio::table]] global {
    asset                 swax_currently_earning;
    asset                 swax_currently_backing_lswax;
    asset                 liquified_swax;
    asset                 revenue_awaiting_distribution;
    asset                 total_revenue_distributed;
    asset                 wax_for_redemption;
    uint64_t              last_epoch_start_time;
    asset                 wax_available_for_rentals;
    asset                 cost_to_rent_1_wax;
    name                  current_cpu_contract;
    uint64_t              next_stakeall_time;
    uint64_t              last_incentive_distribution;
    asset                 incentives_bucket;
    asset                 total_value_locked;
    uint64_t              total_shares_allocated;
    uint64_t              last_compound_time;
    asset                 minimum_stake_amount;
    asset                 minimum_unliquify_amount;
    uint64_t              initial_epoch_start_time;
    uint64_t              cpu_rental_epoch_length_seconds;
    uint64_t              seconds_between_epochs;
    uint64_t              user_share_1e6;
    uint64_t              pol_share_1e6;
    uint64_t              ecosystem_share_1e6;
    vector<name>          admin_wallets;
    vector<name>          cpu_contracts;
    uint64_t              redemption_period_length_seconds;
    uint64_t              seconds_between_stakeall;
    name                  fallback_cpu_receiver;
    uint64_t              protocol_fee_1e6;
    asset                 total_rewards_claimed;

    EOSLIB_SERIALIZE(global, (swax_currently_earning)
                             (swax_currently_backing_lswax)
                             (liquified_swax)
                             (revenue_awaiting_distribution)
                             (total_revenue_distributed)
                             (wax_for_redemption)
                             (last_epoch_start_time)
                             (wax_available_for_rentals)
                             (cost_to_rent_1_wax)
                             (current_cpu_contract)
                             (next_stakeall_time)
                             (last_incentive_distribution)
                             (incentives_bucket)
                             (total_value_locked)
                             (total_shares_allocated)
                             (last_compound_time)
                             (minimum_stake_amount)
                             (minimum_unliquify_amount)
                             (initial_epoch_start_time)
                             (cpu_rental_epoch_length_seconds)
                             (seconds_between_epochs)
                             (user_share_1e6)
                             (pol_share_1e6)
                             (ecosystem_share_1e6)
                             (admin_wallets)
                             (cpu_contracts)
                             (redemption_period_length_seconds)
                             (seconds_between_stakeall)
                             (fallback_cpu_receiver)
                             (protocol_fee_1e6)
                             (total_rewards_claimed)
                    )
  };
  using global_singleton = eosio::singleton<"global"_n, global>; 

}