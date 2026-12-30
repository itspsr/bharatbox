import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DriveHealth} from '../apps/web/app/drive-health';
import {WorkspaceLanguage} from '../apps/web/app/workspace-language';
import type {Language} from '../apps/web/app/polish-copy';

function render(status:string|null,temperatureC:number|null=null,value:Language='en',diskAlert=false){
  const reading=status===null?null:{status,temperatureC};
  return renderToStaticMarkup(createElement(WorkspaceLanguage.Provider,{value},
    createElement(DriveHealth,{reading,diskAlert,threshold:48})));
}

test('drive warning gives one action and keeps diagnostics collapsed',()=>{
  for(const status of ['failed','warning']){
    const html=render(status,50,'en',true);
    assert.equal(html.match(/role="alert"/g)?.length,1);
    assert.match(html,/Copy your photos to another drive now/);
    assert.doesNotMatch(html.split('<details>')[0],/SMART|°C|failed/);
    assert.match(html,/<details>.*SMART.*50°C/);
    assert.match(render(status,null,'hi'),/दूसरी ड्राइव पर कॉपी करें/);
    assert.match(render(status,null,'hinglish'),/doosri drive/);
  }
});

test('custom temperature threshold and server alerts override passed readings',()=>{
  assert.doesNotMatch(render('passed',47),/role=/);
  assert.match(render('passed',48),/too hot/);
  assert.match(render('passed',48,'hi'),/बहुत गर्म/);
  assert.match(render('passed',40,'en',true),/role="alert"/);
});

test('missing and unavailable readings ask for help without claiming failure',()=>{
  for(const status of [null,'unavailable']){
    assert.match(render(status),/Ask the person/);
    assert.match(render(status,null,'hi'),/जाँच करने को कहें/);
    assert.doesNotMatch(render(status),/role="alert"|passed/);
  }
});
