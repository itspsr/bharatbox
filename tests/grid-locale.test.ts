import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gridLocale} from '../sheets/grid-locale.js';

test('sheet locale overlay translates known controls, preserves placeholders and does not modify vendor formula help',()=>{
 const english={'sheets-ui':{toolbar:{font:'Font',bold:'Bold'},rightClick:{freeze:'Freeze to row {0}',unknown:'Vendor-only phrase'}},ui:{ribbon:{start:'Start'}},'engine-formula':{name:'Font',description:'Technical syntax'}};
 const hi=gridLocale(english,'hi');
 assert.equal(hi['sheets-ui'].toolbar.font,'फ़ॉन्ट');
 assert.equal(hi['sheets-ui'].toolbar.bold,'मोटा अक्षर');
 assert.equal(hi['sheets-ui'].rightClick.freeze,'पंक्ति {0} तक फ़्रीज़ करें');
 assert.equal(hi['sheets-ui'].rightClick.unknown,'Vendor-only phrase');
 assert.equal(hi.ui.ribbon.start,'शुरू करें');
 assert.equal(gridLocale(english,'hinglish').ui.ribbon.start,'Shuru karo');
 assert.equal(hi['engine-formula'],english['engine-formula']);
 assert.equal(english['sheets-ui'].toolbar.font,'Font');
 assert.equal(gridLocale(english,'en'),english);
});
