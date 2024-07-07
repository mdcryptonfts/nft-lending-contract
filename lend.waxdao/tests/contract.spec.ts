const { nameToBigInt, TimePoint, expectToThrow } = require("@eosnetwork/vert");
const { Asset, Int64, Name, UInt64, UInt128, TimePointSec } = require('@wharfkit/antelope');
const { assert } = require("chai");

const { a, b, c, d, e, blockchain, contracts, init, initial_state, incrementTime } = require("./setup.spec.ts")

/* Runs before each test */
beforeEach(async () => {
    blockchain.resetTables()
    await init()
})

/**
 * Contracts Needed:
 * 
 * Atomicassets
 * token.fusion
 * eosio.token
 * dapp.fusion
 * 
 * Any dependencies AA has
 * Possibly cpu.fusion and/or pol.fusion (accounts should be fine instead of contracts)
 */

describe('\n\ncheck AA is working', () => {

    it('error: sender doesnt own', async () => {
        const action = contracts.atomicassets.actions.transfer(['mike', 'waxdao', [1923], 'hi']).send('mike@active');
        await expectToThrow( action, `eosio_assert: Sender doesn't own at least one of the provided assets (ID: 1923)` );
    });  
});