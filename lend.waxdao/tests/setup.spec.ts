const { Blockchain, nameToBigInt, TimePoint, expectToThrow } = require("@eosnetwork/vert");
const { Asset, Int64, Name, UInt64, UInt128, TimePointSec } = require('@wharfkit/antelope');
const { assert } = require("chai");
const blockchain = new Blockchain();
const { wax } = require("./helpers.ts")

const [a, b, c, d, e] = blockchain.createAccounts('mike', 'waxdao', 'fees.waxdao', 'eosio', 'alice')

const contracts = {
    atomicassets: blockchain.createContract('atomicassets', '../atomicassets/build/atomicassets'),
    lending: blockchain.createContract('lend.waxdao', 'build/lending'),
    wax: blockchain.createContract('eosio.token', '../eosio.token/build/token')
}

const initial_state = {
    chain_time: 1710460800,
    wax_supply: `46116860184.27387903 WAX`,
}

const setTime = async (seconds) => {
    const time = TimePointSec.fromInteger(seconds);
    return blockchain.setTime(time);    
}

function incrementTime(seconds = TEN_MINUTES) {
    const time = TimePointSec.fromInteger(seconds);
    return blockchain.addTime(time);
}

const init = async () => {
    await setTime(initial_state.chain_time);
    await contracts.wax.actions.create(['eosio', initial_state.wax_supply]).send();
    await contracts.wax.actions.issue(['eosio', initial_state.wax_supply, 'issuing wax']).send('eosio@active');
    await contracts.wax.actions.transfer(['eosio', 'mike', wax(1000), 'sending wax to mike']).send('eosio@active');
    await contracts.atomicassets.actions.init([]).send('atomicassets@active');
}

module.exports = {
    a, b, c, d, e,
    blockchain,
    contracts,
    incrementTime,
    init,
    initial_state,
    setTime,
}