"""Probe browser export after async work, with a mocked native share sheet."""
from playwright.sync_api import sync_playwright
import sys,shutil
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=b.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    page.set_default_timeout(60000)
    page.route("**/v1/**", lambda r:r.abort())
    page.add_init_script("""localStorage.wg_closet=JSON.stringify(Array.from({length:24},(_,i)=>({id:'id'+i,name:'測試衣物'+i,category:'上衣'})));
      Object.defineProperty(navigator,'canShare',{value:()=>true});
      Object.defineProperty(navigator,'share',{value:async({files})=>{
        window.accepted=navigator.userActivation.isActive && files[0].name.endsWith('.json') && files[0].size>24*1024*1024
      }});""")
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    page.get_by_role("button",name="設定",exact=True).first.click()
    page.evaluate("""()=>new Promise(resolve=>{indexedDB.open('wardrobe_db').onsuccess=e=>{
       const s=e.target.result.transaction('images','readwrite').objectStore('images');
       const v='data:image/jpeg;base64,/9j/'+ 'A'.repeat(1024*1024);
       for(let i=0;i<24;i++)s.put(v,'id'+i);
       s.transaction.oncomplete=()=>resolve(true)
    }})""")
    page.get_by_text("匯出備份",exact=True).click()
    page.get_by_text("分享並儲存到檔案").tap()
    assert page.evaluate('window.accepted')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    with page.expect_download() as dl:
        page.get_by_role("link",name="下載 JSON").click()
    page.get_by_label('選擇衣櫥備份檔').set_input_files(dl.value.path())
    page.get_by_text("單品 24 件",exact=False).first.wait_for()
    print("PASS 24 MiB export, user-activated share, download, integrity and restore preview")
    b.close()
