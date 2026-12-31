"""Roundtrip using disposable browser profiles and generated images."""
import json, shutil, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p, tempfile.TemporaryDirectory() as folder:
    browser=p.chromium.launch(executable_path=shutil.which("chromium"))
    def open_settings(browser, name):
        page=browser.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
        page.set_default_timeout(35000)
        page.on("pageerror", lambda e: print(e))
        page.route("**/v1/**",lambda r:r.abort())
        page.add_init_script("""if(!sessionStorage.initial){
          sessionStorage.initial=1;
          const id='""" + name + """';
          const image=document.createElement('canvas').toDataURL();
          localStorage.wg_closet=JSON.stringify([{name:id,id,image,category:'上衣'}]);
          localStorage.wg_gemini_key='test-only-'+id;
          localStorage.wg_profile=JSON.stringify({height:id==='sweater'?172:180});
          localStorage.wg_favorites=JSON.stringify([{id:'f',outfit:{topId:id},lookId:'look-one'}]);
          localStorage.wg_timeline=JSON.stringify([{id:'t',outfit:{topId:id}}]);
          localStorage.wg_notes=JSON.stringify([{id:'n',text:'test',image}]);
        }""")
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.get_by_role('button',name='設定',exact=True).first.click()
        page.get_by_text("資料備份與還原").wait_for()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        return page
    source=open_settings(browser,'sweater')
    source.evaluate("""()=>new Promise(resolve=>{
       indexedDB.open('wardrobe_db').onsuccess=e=>{
        const store=e.target.result.transaction('images','readwrite').objectStore('images');
        const img=JSON.parse(localStorage.wg_closet)[0].image;
        for(const key of ['sweater','sweater:original','look-one','unreferenced'])store.put(img,key);
        store.put(img.replace('image/png','application/octet-stream'),'sweater:original');
        store.put(Array(4).fill(img),'turntable-v1');
        store.transaction.oncomplete=()=>resolve(true);
       }
    })""")
    def export(page):
        page.get_by_text("匯出備份",exact=True).click()
        download=page.get_by_role("link",name="下載 JSON")
        download.wait_for()
        with page.expect_download() as dl:
            download.click()
        file=Path(folder)/dl.value.suggested_filename
        dl.value.save_as(file)
        text=file.read_text()
        assert 'test-only' not in text and 'unreferenced' not in text
        import hashlib
        payload=json.loads(text)
        body=json.dumps(payload["snapshot"],separators=(",",":"),ensure_ascii=False)
        assert hashlib.sha256(body.encode()).hexdigest()==payload["hash"]
        return file,payload["snapshot"]
    _,ordinary=export(source)
    assert len(ordinary['images'])==3
    source.get_by_label('一併匯出').check()
    file,complete=export(source)
    assert len(complete['images'])==4
    target=p.webkit.launch(executable_path=sys.argv[2]) if len(sys.argv)>2 else browser
    page=open_settings(target,'coat')
    choose=page.get_by_label('選擇衣櫥備份檔')
    legacy=Path(folder)/'old.json'
    legacy.write_text(file.read_text().replace('"layout":"lines",','').replace('\n',''))
    choose.set_input_files(legacy)
    page.get_by_text("取消",exact=True).first.click()
    damaged=Path(folder)/'bad.json'
    damaged.write_text(file.read_text().replace("sweater","edited"))
    choose.set_input_files(damaged)
    page.get_by_text("備份檔格式錯誤",exact=False).wait_for()
    choose.set_input_files(file)
    page.get_by_text("取消",exact=True).first.click()
    assert "coat" in page.evaluate("localStorage.wg_closet")
    choose.set_input_files(file)
    page.on('dialog',lambda d:d.accept())
    confirm=page.get_by_text("確認覆蓋並還原",exact=True)
    page.evaluate("""()=>{const put=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){
       if(k==='wg_profile'){Storage.prototype.setItem=put;throw new DOMException('full','QuotaExceededError')}
       return put.call(this,k,v);
      }}""")
    confirm.click()
    page.get_by_text("裝置可用儲存空間不足",exact=False).wait_for()
    assert "coat" in page.evaluate("localStorage.wg_closet")
    assert page.evaluate("JSON.parse(localStorage.wg_profile).height")==180
    with page.expect_navigation(wait_until="domcontentloaded"):
        confirm.click()
    page.get_by_role("button",name="設定",exact=True).first.click()
    assert page.evaluate("localStorage.wg_gemini_key")=="test-only-coat"
    assert page.evaluate("JSON.parse(localStorage.wg_profile).height")==172
    page.get_by_label('一併匯出').check()
    _,result=export(page)
    assert result['rows']==complete['rows'] and result['images']==complete['images']
    assert result['data']==complete['data']
    print("PASS export, privacy, corruption, cancel, quota rollback, restore, re-export")
    target.close()
    if target!=browser: browser.close()
