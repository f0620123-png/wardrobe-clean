"""Mobile UI, synthetic closet, deterministic local weather, no Gemini key."""
import sys,shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=b.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    page.set_default_timeout(20000)
    calls=[]
    page.route('**/api/gemini*',lambda r:(calls.append(1),r.abort()))
    page.route('**/v1/search?*',lambda r:r.fulfill(json={'results':[{'latitude':25,'longitude':121,'name':'台北'}]}))
    page.route('**/v1/forecast?*',lambda r:r.fulfill(json={'current':{'temperature_2m':21,'apparent_temperature':21}}))
    page.add_init_script("""if(!sessionStorage.started){
    sessionStorage.started='1';
    const image=document.createElement('canvas').toDataURL();
    localStorage.setItem('wg_closet',JSON.stringify([
    ['短袖條紋','上衣','#264ba3'],['短袖印花','上衣','#ef8065'],['薄長褲','下著','#222222'],['薄外套','外套','#fafafa'],["黑色長褲","下著","#111111"],["牛仔褲","下著","#111166"],["白色球鞋","鞋子","#ffffff"],["黑色球鞋","鞋子","#111111"],['羊毛大衣','外套','#cccccc']
    ].map(([name,category,dominant],idx)=>({name,category,id:String(idx+1),image,colors:{dominant},fit:'合身',style:'極簡',formality:'休閒',location:'台北'}))))}""")
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    def tap(name):
        page.get_by_role("button",name=name,exact=True).first.tap()
    def items():
        return page.locator(".anchor-piece img").evaluate_all("els=>els.map(e=>e.alt)")
    page.on('pageerror',lambda err:print(err))
    tap("薄外套")
    tap("用這件幫我搭配")
    page.get_by_text("方案 3").wait_for()
    page.get_by_label("再鎖定單品").select_option("1")
    tap("換一套")
    old=items()
    assert {"薄外套","短袖條紋"}<=set(old),old
    page.locator(".anchor-piece select").first.select_option(index=1)
    changed=items()
    assert len(set(old)^set(changed))==2
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    tap("收藏這套")
    page.get_by_text("已收藏",exact=True).first.wait_for()
    saved=page.evaluate("JSON.parse(localStorage.wg_favorites)[0].outfit")
    assert saved['outerId']=='4' and saved['topId']=='1',saved
    tap('虛擬模特試穿')
    tap('回指定搭配')
    page.locator('.anchor-piece').first.wait_for()
    assert changed==items(),items()
    page.get_by_label("再鎖定單品").select_option("2")
    page.get_by_text("上衣只能鎖定一件",exact=False).wait_for()
    tap("解鎖 短袖印花")
    page.get_by_text("方案 3").wait_for()
    assert not calls
    print("PASS mobile lock, rotate, replace, favorite, preview, conflict, no Gemini requests")
    b.close()
