const { nameToBigInt, TimePoint, expectToThrow } = require("@eosnetwork/vert");
const { Asset, Int64, Name, UInt64, UInt128, TimePointSec } = require('@wharfkit/antelope');
const { assert } = require("chai");
const { almost_equal, ERR_LISTING_DOESNT_EXIST, ERR_NO_BALANCE, ERR_OFFER_DOESNT_EXIST, OFFER_STATUSES, 
        STATUSES, lswax, swax, wax } = require("./helpers.ts");

const { blockchain, contracts, getAllBalances, getAssets, getBalance, getFusionState, getLendingState, getLoans, 
        getOffers, init, initial_state, incrementTime, stake } = require("./setup.spec.ts")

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
 * ✔️ token.fusion
 * ✔️ eosio.token
 * ✔️ dapp.fusion
 * 
 */

describe('newlisting action', () => {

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
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [1099511627776], false, []]).send('mike@active');
        const loans = await getLoans();
        assert( loans.length == 1, "there should be 1 loan" );
    });  

    it('success, whitelisted', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [1099511627776], true, ['mike', 'bob']]).send('mike@active');
        const loans = await getLoans();
        assert( loans[0]?.is_whitelisted, "loan should be whitelisted" );
        assert( loans[0]?.whitelisted_wallets.length == 2, "loan should have 2 whitelisted wallets" );
    });                         
});

describe('start_loan memo', () => {

    it('error: wrong contract', async () => {
        const action = contracts.wax.actions.transfer(['waxdao', 'lend.waxdao', wax(100), '|start_loan|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: token does not match the expected contract` );
    });  
         
    it('error: incomplete memo', async () => {
        await stake('waxdao', wax(100), true);
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: memo for start_loan operation is incomplete` );
    });       

    it('error: call registeruser first', async () => {
        await stake('waxdao', wax(100), true);
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: you must call the registeruser action first` );
    });    

    it('error: listing doesnt exist', async () => {
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });     
      
    it('error: not borrowable at this stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [1099511627776], false, []]).send('mike@active');
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: listing is not borrowable at this stage` );
    }); 

    it('error: cant borrow your own listing', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('mike', wax(100), true);
        await contracts.lending.actions.registeruser(['mike']).send('mike@active');
        const action = contracts.lswax.actions.transfer(['mike', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('mike@active');
        await expectToThrow( action, "eosio_assert: you can not borrow your own listing" );
    });          

    it('error: not whitelisted', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [1099511627776], true, ['mike']]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: you are not whitelisted for this listing` );
    });      

    it('error: bad health factor', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(100), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: the LTV on this loan would be above the max health factor` );
    }); 

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        const loans = await getLoans();
        assert( loans.length == 1, "loans length should be 1" );
        assert( loans[0].status == STATUSES.BORROWED, "loan status should be borrowed" );
    });
});

describe('liquidate action', () => {

    it('error: missing auth', async () => {
        const action = contracts.lending.actions.liquidate(['mike', 0]).send('eosio@active');
        await expectToThrow( action, `missing required authority mike` );
    });  

    it('error: listing doesnt exist', async () => {
        const action = contracts.lending.actions.liquidate(['mike', 0]).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });   

    it('error: cant liquidate at this stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.liquidate(['waxdao', 0]).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: loan is not in a stage where it can be liquidated` );
    });   

    it('error: liquidator balance doesnt exist', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');        
        const action = contracts.lending.actions.liquidate(['eosio', 0]).send('eosio@active');
        await expectToThrow( action, ERR_NO_BALANCE );
    });

    it('error: health factor still ok', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');        
        await contracts.lending.actions.registeruser(['eosio']).send('eosio@active');
        const action = contracts.lending.actions.liquidate(['eosio', 0]).send('eosio@active');
        await expectToThrow( action, `eosio_assert: the health factor on this loan is still ok` );
    });

    it('error: health factor ok at 684 days', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*684)
        await contracts.lending.actions.registeruser(['eosio']).send('eosio@active');
        const action = contracts.lending.actions.liquidate(['eosio', 0]).send('eosio@active');
        await expectToThrow( action, `eosio_assert: the health factor on this loan is still ok` );
    });    

    it('error: cant liquidate if you are the borrower', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*685)
        const action = contracts.lending.actions.liquidate(['waxdao', 0]).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: you can not liquidate your own loan` );
    });  

    it('error: cant liquidate if you are the creator', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*685)
        const action = contracts.lending.actions.liquidate(['mike', 0]).send('mike@active');
        await expectToThrow( action, `eosio_assert: you can not liquidate your own loan` );
    });        

    it('success at 685 days', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*685)
        await contracts.lending.actions.registeruser(['eosio']).send('eosio@active');
        await contracts.lending.actions.liquidate(['eosio', 0]).send('eosio@active');
    });     

    it('success after LTV > 100%', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*1685)
        await contracts.lending.actions.registeruser(['eosio']).send('eosio@active');
        await contracts.lending.actions.liquidate(['eosio', 0]).send('eosio@active');
    });       

});

describe('claimfees action', () => {

    it('error: missing auth', async () => {
        const action = contracts.lending.actions.claimfees(['mike', [0]]).send('eosio@active');
        await expectToThrow( action, `missing required authority mike` );
    });     

    it('error: no balance', async () => {
        const action = contracts.lending.actions.claimfees(['mike', [0]]).send('mike@active');
        await expectToThrow( action, ERR_NO_BALANCE );
    });       

    it('error: listing doesnt exist', async () => {
        await contracts.lending.actions.registeruser(['mike']).send('mike@active');
        const action = contracts.lending.actions.claimfees(['mike', [0]]).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });        

    it('error: not in BORROWED phase', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.claimfees(['mike', [0]]).send('mike@active');
        await expectToThrow( action, `eosio_assert: loan must be in the BORROWED phase to claim fees` );
    });
    
    it('error: only the loan creator can claim fees', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lending.actions.claimfees(['waxdao', [0]]).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: only the loan creator can claim fees` );
    }); 

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*20);
        await contracts.lending.actions.claimfees(['mike', [0]]).send('mike@active');
    });         

});

describe('eraseloan action', () => {

    it('error: listing doesnt exist', async () => {
        const action = contracts.lending.actions.eraseloan([0]).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });    

    it('error: missing auth of creator', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.eraseloan([0]).send('waxdao@active');
        await expectToThrow( action, `missing required authority mike` );
    });
        
    it('error: cant cancel at this stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');        
        const action = contracts.lending.actions.eraseloan([0]).send('mike@active');
        await expectToThrow( action, `eosio_assert: loan can not be cancelled at this stage` );
    });  

    it('success before NFT deposit', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.lending.actions.eraseloan([0]).send('mike@active');
        const loans = await getLoans();
        assert( loans.length == 0, "there should be 0 loans" );
    });         

    it('success after NFT deposit', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')        
        const assets_before = await getAssets('mike');
        await contracts.lending.actions.eraseloan([0]).send('mike@active');
        const loans = await getLoans();
        assert( loans.length == 0, "there should be 0 loans" );
        const assets_after = await getAssets('mike');
        assert( assets_before.length == 1 && assets_after.length == 2, "there should be 1 asset before and 2 assets after" );
    });       

});

describe('add_collateral memo', () => {

    it('error: wrong contract', async () => {
        const action = contracts.wax.actions.transfer(['waxdao', 'lend.waxdao', wax(100), '|add_collateral|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: token does not match the expected contract` );
    });  
         
    it('error: incomplete memo', async () => {
        await stake('waxdao', wax(100), true);
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|add_collateral|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: memo for add_collateral operation is incomplete` );
    });  

    it('error: listing doesnt exist', async () => {
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|add_collateral|0|']).send('waxdao@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });          

    it('error: status must be BORROWED', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        const action = contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|add_collateral|0|']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: collateral can not be added at this stage of a loan` );
    });

    it('error: only the borrower can add', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await stake('mike', wax(100), true);
        const action = contracts.lswax.actions.transfer(['mike', 'lend.waxdao', lswax(100), '|add_collateral|0|']).send('mike@active');
        await expectToThrow( action, `eosio_assert: only the borrower can add collateral` );
    });

    it('success: borrower balance now 200', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(200), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*7);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|add_collateral|0|']).send('waxdao@active');
        const loans = await getLoans();
        assert( loans[0]?.collateral == lswax(200), "borrower should have 200 LSWAX" );
    });    

});

describe('return_borrowed_nfts memo', () => {
         
    it('error: incomplete memo', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(200), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        const action = contracts.atomicassets.actions.transfer(['waxdao', 'lend.waxdao', [1099511627776], '|return_borrowed_nfts|']).send('waxdao@active')
        await expectToThrow( action, `eosio_assert: memo for return_borrowed_nfts operation is incomplete` );
    });  
   
    it('ERR_LISTING_DOESNT_EXIST', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(200), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        const action = contracts.atomicassets.actions.transfer(['waxdao', 'lend.waxdao', [1099511627776], '|return_borrowed_nfts|1|']).send('waxdao@active')
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });

    it('error: wrong loan stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|return_borrowed_nfts|0|']).send('mike@active')
        await expectToThrow( action, `eosio_assert: assets can not be returned at this stage of a loan` );
    });    

    it('error: not the borrower', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(200), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        const action = contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627777], '|return_borrowed_nfts|0|']).send('mike@active')
        await expectToThrow( action, `eosio_assert: only the borrower can return borrowed NFTs` );
    });

    it('error: one of the NFTs doesnt match loan', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(200), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await contracts.atomicassets.actions.mintasset(['mike', 'testcollec12', 'testschema', -1, 'waxdao', [], [], []]).send('mike@active');
        const action = contracts.atomicassets.actions.transfer(['waxdao', 'lend.waxdao', [1099511627778], '|return_borrowed_nfts|0|']).send('waxdao@active')
        await expectToThrow( action, `eosio_assert: one of the NFTs doesn't match this loan` );
    });    
    
    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(200), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*7);
        await contracts.atomicassets.actions.transfer(['waxdao', 'lend.waxdao', [1099511627776], '|return_borrowed_nfts|0|']).send('waxdao@active')
        const mikes_bal = await getBalance('mike');
        const treasury_bal = await getBalance('fees.waxdao');
        const waxdao_bal = await getBalance('waxdao');
        const expected_interest = (80 * 0.1 / 365) * 7;
        assert( waxdao_bal?.loans_repaid == 1, "waxdao should have 1 loan repaid" );
        almost_equal( parseFloat(mikes_bal?.balance), expected_interest * 0.95 );
        almost_equal( parseFloat(treasury_bal?.balance), expected_interest * 0.05 );
        almost_equal( parseFloat(waxdao_bal?.balance), 100 - expected_interest );
    });    
});

describe('foreclose action', () => {

    it('error: missing auth of creator', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.foreclose([0]).send('eosio@active');
        await expectToThrow( action, `missing required authority mike` );
    });  

    it('error: listing doesnt exist', async () => {
        const action = contracts.lending.actions.foreclose([0]).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });   
     
    it('error: must be in borrowed stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.foreclose([0]).send('mike@active');
        await expectToThrow( action, `eosio_assert: loan is not in a stage where it can be foreclosed` );
    }); 

    it('error: health factor still ok', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        const action = contracts.lending.actions.foreclose([0]).send('mike@active');
        await expectToThrow( action, `eosio_assert: the health factor on this loan is still ok` );  
    });    

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await stake('waxdao', wax(100), true);
        await contracts.lending.actions.registeruser(['waxdao']).send('waxdao@active');
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('waxdao@active');
        await incrementTime(86400*800);
        await contracts.lending.actions.foreclose([0]).send('mike@active');
    });             

});

describe('makeoffer action', () => {

    it('error: missing auth of borrower', async () => {
        const action = contracts.lending.actions.makeoffer(['mike', 0, 20000000, wax(50)]).send('eosio@active');
        await expectToThrow( action, `missing required authority mike` );
    });  

    it('error: listing doesnt exist', async () => {
        const action = contracts.lending.actions.makeoffer(['mike', 0, 20000000, wax(50)]).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    }); 
           
    it('error: wrong loan status', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: offer can not be made when the loan is in this stage` );
    }); 

    it('error: cant offer to your own listing', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        const action = contracts.lending.actions.makeoffer(['mike', 0, 20000000, wax(50)]).send('mike@active');
        await expectToThrow( action, `eosio_assert: you can not make an offer on your own listing` );
    });
 
     it('error: under min APR', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        const action = contracts.lending.actions.makeoffer(['waxdao', 0, 1, wax(50)]).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: minimum interest rate is 1000000` );
    });    

    it('error: over max APR', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        const action = contracts.lending.actions.makeoffer(['waxdao', 0, 101000000, wax(50)]).send('waxdao@active');        
        await expectToThrow( action, `eosio_assert: maximum interest rate is 100000000` );
    }); 

    it('error: under min listing price', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        const action = contracts.lending.actions.makeoffer(['waxdao', 0, 10000000, wax(0.5)]).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: minimum listing price is 1.00000000 WAX` );
    });   

    it('error: over max listing price', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        const action = contracts.lending.actions.makeoffer(['waxdao', 0, 10000000, wax(10000001)]).send('waxdao@active');        
        await expectToThrow( action, `eosio_assert: maximum listing price is 10000000.00000000 WAX` );
    });       

    it('error: need to cancel previous offer first', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 10000000, wax(10)]).send('waxdao@active');        
        const action = contracts.lending.actions.makeoffer(['waxdao', 0, 10000000, wax(10)]).send('waxdao@active');        
        await expectToThrow( action, `eosio_assert: you have to cancel your previous offer first` );
    });  

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 10000000, wax(10)]).send('waxdao@active');        
        const offers = await getOffers(0);
        assert( offers?.length == 1, "there should be 1 offer" );
        assert( offers[0]?.borrower == "waxdao" && offers[0]?.price == wax(10), "offer details dont match the expected values" );
    }); 
});

describe('acceptoffer action', () => {

    it('error: listing doesnt exist', async () => {
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(10), 20000000]).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });  

    it('error: offer doesnt exist', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(10), 20000000]).send('mike@active');
        await expectToThrow( action, ERR_OFFER_DOESNT_EXIST );
    }); 

    it('error: missing auth of creator', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(10), 20000000]).send('waxdao@active');
        await expectToThrow( action, `missing required authority mike` );
    });  

    it('error: offer price does not match', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(10), 20000000]).send('mike@active');
        await expectToThrow( action, `eosio_assert: offer price is not the price you specified` );
    }); 

    it('error: interest rate does not match', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(50), 10000000]).send('mike@active');
        await expectToThrow( action, `eosio_assert: offer interest rate is not what you specified` );
    });   

    it('error: offer needs to be funded', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(50), 20000000]).send('mike@active');
        await expectToThrow( action, `eosio_assert: offer needs to be in the FUNDED stage to accept it` );
    });     

    it('error: wrong offer stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        await stake('alice', wax(200), true);
        await contracts.lending.actions.registeruser(['alice']).send('alice@active');
        await contracts.lswax.actions.transfer(['alice', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('alice@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(50), 20000000]).send('mike@active');
        await expectToThrow( action, `eosio_assert: offer needs to be in the FUNDED stage to accept it` );
    });     

    it('error: wrong loan stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        await stake('waxdao', wax(200), true);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|fund_offer|0|']).send('waxdao@active');
        await stake('alice', wax(200), true);
        await contracts.lending.actions.registeruser(['alice']).send('alice@active');
        await contracts.lswax.actions.transfer(['alice', 'lend.waxdao', lswax(100), '|start_loan|0|']).send('alice@active');
        const action = contracts.lending.actions.acceptoffer([0, 'waxdao', wax(50), 20000000]).send('mike@active');
        await expectToThrow( action, `eosio_assert: offer can not be accepted while loan is in this stage` );
    });           

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        await stake('waxdao', wax(200), true);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|fund_offer|0|']).send('waxdao@active');
        await contracts.lending.actions.acceptoffer([0, 'waxdao', wax(50), 20000000]).send('mike@active');
        const loans = await getLoans();
        assert( loans?.length == 1, "there should be 1 loan" );
        assert( loans[0]?.borrower == "waxdao", "borrower should be waxdao" );
        assert( loans[0]?.listing_price == wax(50), "loan price should be 50 wax" );
        const offers = await getOffers(0);
        assert( offers[0]?.status == STATUSES.BORROWED, "status should be borrowed" );
        const assets = await getAssets('waxdao');
        assert( assets?.length == 1, "waxdao should have 1 NFT" );
    });

});

describe('canceloffer action', () => {

    it('error: offer doesnt exist', async () => {
        const action = contracts.lending.actions.canceloffer([0, 'waxdao']).send('waxdao@active');
        await expectToThrow( action, ERR_OFFER_DOESNT_EXIST );
    }); 

    it('error: missing auth of borrower', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const action = contracts.lending.actions.canceloffer([0, 'waxdao']).send('eosio@active');
        await expectToThrow( action, `missing required authority waxdao` );
    });    

    it('error: wrong offer stage', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        await stake('waxdao', wax(200), true);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|fund_offer|0|']).send('waxdao@active');
        await contracts.lending.actions.acceptoffer([0, 'waxdao', wax(50), 20000000]).send('mike@active');
        const action = contracts.lending.actions.canceloffer([0, 'waxdao']).send('waxdao@active');
        await expectToThrow( action, `eosio_assert: offer can not be cancelled in this stage` );
    });

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const offers_before = await getOffers(0);
        assert( offers_before?.length == 1, "there should be 1 offer" );
        await stake('waxdao', wax(200), true);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|fund_offer|0|']).send('waxdao@active');
        await contracts.lending.actions.canceloffer([0, 'waxdao']).send('waxdao@active');
        const offers_after = await getOffers(0);
        assert( offers_after?.length == 0, "offer should be erased" );
    });

});

describe('rejectoffer action', () => {

    it('error: listing doesnt exist', async () => {
        const action = contracts.lending.actions.rejectoffer([0, 'waxdao']).send('mike@active');
        await expectToThrow( action, ERR_LISTING_DOESNT_EXIST );
    });  

    it('error: offer doesnt exist', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        const action = contracts.lending.actions.rejectoffer([0, 'waxdao']).send('mike@active');
        await expectToThrow( action, ERR_OFFER_DOESNT_EXIST );
    }); 

    it('error: missing auth of loan creator', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const offers_before = await getOffers(0);
        assert( offers_before?.length == 1, "there should be 1 offer" );
        await stake('waxdao', wax(200), true);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|fund_offer|0|']).send('waxdao@active');
        const action = contracts.lending.actions.rejectoffer([0, 'waxdao']).send('waxdao@active');
        await expectToThrow( action, `missing required authority mike` );
    }); 

    it('error: offer needs to be funded to reject it', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const action = contracts.lending.actions.rejectoffer([0, 'waxdao']).send('mike@active');
        await expectToThrow( action, `eosio_assert: offer needs to be in the FUNDED stage to reject it` );
    });   

    it('success', async () => {
        await contracts.lending.actions.newlisting(['mike', 10000000, wax(80), [1099511627776], false, []]).send('mike@active');
        await contracts.atomicassets.actions.transfer(['mike', 'lend.waxdao', [1099511627776], '|deposit|0|']).send('mike@active')
        await contracts.lending.actions.makeoffer(['waxdao', 0, 20000000, wax(50)]).send('waxdao@active');
        const offers_before = await getOffers(0);
        assert( offers_before?.length == 1, "there should be 1 offer" );
        await stake('waxdao', wax(200), true);
        await contracts.lswax.actions.transfer(['waxdao', 'lend.waxdao', lswax(100), '|fund_offer|0|']).send('waxdao@active');
        await contracts.lending.actions.rejectoffer([0, 'waxdao']).send('mike@active');
        const offers_after = await getOffers(0);
        assert( offers_after[0]?.status == OFFER_STATUSES.OFFER_REJECTED, "offer should be rejected" );        
    });     

});