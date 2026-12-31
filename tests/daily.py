"""Serve build/ on 127.0.0.1:3177 and run node tests/daily-server.cjs with a fresh in-memory store before testing."""
from playwright.sync_api import sync_playwright
import shutil,sys
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=b.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    page.set_default_timeout(30000)
    page.on("dialog",lambda d:d.accept())
    page.route("**/v1/**",lambda r:r.abort())
    page.add_init_script("""if(!localStorage.seed){localStorage.seed=1;localStorage.wg_closet=JSON.stringify(["白襯衫","長褲","黑毛衣","皮鞋","外套"].map((name,n)=>({name,id:"i"+n,category:["上衣","下著","上衣","鞋子","外套"][n],location:"台北",image:document.createElement("canvas").toDataURL()})))}""")
    page.goto('http://127.0.0.1:3181')
    def tap(s):page.get_by_role('button',name=s,exact=True).first.click()
    tap("設定")
    page.evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}})")
    tap("複製男裝學習指令")
    assert 'Threads' in page.evaluate('window.copied')
    page.get_by_label("網站管理碼").fill('b'*64)
    tap("同意並啟用同步")
    page.get_by_role("checkbox",name="學習知識庫",exact=True).check()
    tap("套用並同步")
    tap("換發並複製新憑證")
    page.wait_for_function("window.copied.length===64")
    headers={"Authorization":"Bearer "+page.evaluate('window.copied')}
    endpoint='http://127.0.0.1:3181/api/wardrobe'
    tap("開啟每日推薦")
    page.get_by_role('button',name="停止每日推薦").wait_for()
    tap("複製每日推薦指令")
    page.wait_for_function("window.copied.includes('published')")
    import datetime
    date=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat()
    state=page.request.get(endpoint,headers=headers).json()
    looks=[dict(title="測試"+str(i),reason="保暖",ids=ids) for i,ids in enumerate([['i0','i1','i3','i4'],['i2','i1','i3'],['i0','i1']])]
    r=page.request.post(endpoint,headers=headers,data=dict(action="daily",date=date,looks=looks,revision=state["revision"]))
    assert r.json().get("result")=="published",r.status
    page.evaluate('sessionStorage.clear()')
    page.goto('http://127.0.0.1:3181/?view=today')
    page.get_by_text('測試0',exact=True).wait_for()
    assert page.locator('.daily-card').count()==3
    page.wait_for_function("Array.from(document.querySelectorAll('.daily-card img')).filter(i=>i.naturalWidth>0).length===9")
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    tap("更換白襯衫")
    tap("黑毛衣")
    tap("收藏穿搭")
    tap("今天穿這套")
    tap("喜歡")
    page.get_by_label("穿著時的氣溫").first.fill('12')
    tap("太冷")
    page.wait_for_function("JSON.parse(localStorage.wg_favorites)[0].outfit.topId==='i2'&&JSON.parse(localStorage.wg_timeline)[0].woreAt&&JSON.parse(localStorage.wg_notes)[0].feel==='太冷'")
    tap("虛擬試穿")
    page.get_by_role('button',name='虛擬模特',exact=True).first.wait_for()
    print("PASS daily UI and live disposable API, scoped refresh, swap, save, diary, feedback and try-on")
    b.close()
