const { nameToBigInt, TimePoint, expectToThrow } = require("@eosnetwork/vert");
const { Asset, Int64, Name, UInt64, UInt128, TimePointSec } = require('@wharfkit/antelope');
const { assert } = require("chai");
const { wax } = require("./helpers.ts");

const { a, b, c, d, e, blockchain, contracts, getLoans, init, initial_state, incrementTime } = require("./setup.spec.ts")

/* Runs before each test */
beforeEach(async () => {
    blockchain.resetTables()
    await init()
})

/* Runs after each test */
afterEach(async () => {
    // make sure global counter matches length of listings
})

/**
 * Contracts Needed:
 * 
 * ✔️ Atomicassets
 * token.fusion
 * ✔️ eosio.token
 * dapp.fusion
 * 
 * Possibly cpu.fusion and/or pol.fusion (accounts should be fine instead of contracts)
 */

describe('\n\ncreate listing', () => {

    it('error: missing auth', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [222], false, []]).send('eosio@active');
        await expectToThrow( action, `missing required authority mike` );
    });  

    it('error: under min APR', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 1, wax(100), [222], false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: minimum interest rate is 1000000` );
    });    

    it('error: over max APR', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 101000000, wax(100), [222], false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: maximum interest rate is 100000000` );
    });   

    it('error: has duplicates', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [222, 222], false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: assets_to_assert can not have duplicates` );
    });  

    it('error: no assets asserted', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [], false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: must include at least 1 asset ID` );
    });  

    it('error: too many assets asserted', async () => {
        let assets = [];
        let id = 1;
        while(id < 55){ assets.push(id); id++; }
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(100), assets, false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: max assets per listing is 50` );
    });  

    it('error: under min listing price', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(0.5), [222], false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: minimum listing price is 1.00000000 WAX` );
    });   

    it('error: over max listing price', async () => {
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(10000001), [222], false, []]).send('mike@active');
        await expectToThrow( action, `eosio_assert: maximum listing price is 10000000.00000000 WAX` );
    });   

    it('error: max whitelist size', async () => {
        let wallets = [];
        let wallet = 'bob';
        let count = 0;
        while(count < 501){ wallets.push(wallet); count++; }
        const action = contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [222], true, wallets]).send('mike@active');
        await expectToThrow( action, `eosio_assert: whitelist is too large` );
    });  

    it('success, no whitelist', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [222], false, []]).send('mike@active');
        const loans = await getLoans();
        assert( loans.length == 1, "there should be 1 loan" );
    });  

    it('success, whitelisted', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [222], true, ['mike', 'bob']]).send('mike@active');
        const loans = await getLoans();
        assert( loans[0]?.is_whitelisted, "loan should be whitelisted" );
        assert( loans[0]?.whitelisted_wallets.length == 2, "loan should have 2 whitelisted wallets" );
    });                         
});

