"""Run against a fresh DEVICE_TEST=1 node tests/daily-server.cjs and serve build on localhost:3177."""
from playwright.sync_api import sync_playwright
import datetime, shutil
base='http://127.0.0.1:3182'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium'))
    def client():
        page=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
        page.set_default_timeout(15000)
        page.on("dialog",lambda d:d.accept())
        page.on("pageerror",lambda e:print(str(e)[:120]))
        page.route('**/v1/**',lambda r:r.abort())
        return page
    def tap(page,s):page.get_by_role('button',name=s,exact=True).first.click()
    a=client()
    a.add_init_script("""if(!localStorage.seed){localStorage.seed=1;localStorage.wg_closet=JSON.stringify(Array.from({length:118},(_,i)=>({id:'test'+i,name:'單品'+i,category:i?'下著':'上衣',location:'台北',image:document.createElement('canvas').toDataURL()})));localStorage.wg_notes=JSON.stringify([{id:'note',type:'idea',createdAt:100,text:'配色'}])}""")
    a.goto(base)
    tap(a,'設定')
    a.locator("summary").filter(has_text="私人衣櫥").first.click()
    a.get_by_label('網站管理碼').fill('b'*64)
    tap(a,'同意並啟用同步')
    a.locator("summary").filter(has_text="分享範圍").first.click()
    for label in ["衣物照片","收藏穿搭","穿搭日曆","身形與偏好","學習知識庫"]:
        a.get_by_role('checkbox',name=label,exact=True).check()
    tap(a,"套用並同步")
    a.locator("summary").filter(has_text="上次同步").first.click()
    a.get_by_text("衣物照片 118",exact=False).first.wait_for()
    a.locator("summary").filter(has_text="配對新裝置").first.click()
    tap(a,'產生一次性配對碼')
    code=a.get_by_label('一次性配對碼',exact=True).input_value()
    def request(key,body=None):
        method=a.request.post if body else a.request.get
        return method(base+'/api/wardrobe',headers={'Authorization':'Bearer '+key},data=body).json()
    admin='b'*64
    agent=request(admin,dict(action='pair'))['token']
    request(admin,dict(action='dailyAccess',enable=True))
    date=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).date().isoformat()
    state=request(agent)
    assert request(agent,dict(action='daily',revision=state['revision'],date=date,looks=[dict(title='測試穿搭',reason='暖',ids=['test0','test1'])]))['result']=='published'
    second=client()
    second.goto('http://localhost:3179/space.html')
    f=second.frames[-1]
    f.locator('button[aria-label="設定"],input[aria-label="輸入裝置配對碼"]').first.wait_for()
    if f.get_by_label('設定',exact=True).count():tap(f,'設定')
    if f.locator(".sync-panel").count(): f.locator("summary").filter(has_text="私人衣櫥").first.click()
    assert f.get_by_label('網站管理碼').count()==0
    f.get_by_label('輸入裝置配對碼').fill(code)
    tap(f,'連結私人衣櫥')
    f.get_by_text('私人衣櫥 ·',exact=False).first.wait_for()
    print("paired")
    tap(f,"學習")
    f.get_by_text('知識庫 1',exact=True).wait_for()
    tap(f,"今日")
    f.get_by_text('測試穿搭',exact=True).wait_for()
    f.wait_for_function("Array.from(document.querySelectorAll('.daily-card img')).filter(i=>i.naturalWidth>0).length===2")
    tap(f,'收藏穿搭')
    tap(f,'今天穿這套')
    tap(f,'設定')
    f.locator('.sync-panel > summary').click()
    tap(f,'立即同步')
    f.locator("summary").filter(has_text="上次同步").first.click()
    f.get_by_text('收藏穿搭 1',exact=False).first.wait_for()
    assert len(request(admin)['items'])==118
    assert len(request(admin)['shared']['calendar'])==1
    assert f.evaluate("()=>{try{return !localStorage.wg_closet && !sessionStorage.wg_owner_session && !(localStorage.wg_favorites||'').includes('測試穿搭')}catch(e){return e.name==='SecurityError'}}")
    tap(a,'立即同步')
    a.wait_for_function("localStorage.wg_favorites.includes('測試穿搭')")
    tap(a,'重新讀取已配對裝置')
    tap(a,'解除授權')
    tap(f,'立即同步')
    f.get_by_text('示範衣櫥',exact=False).or_(f.get_by_label('輸入裝置配對碼')).or_(f.locator('.sync-panel').filter(has_text='連結裝置')).first.wait_for()
    assert f.evaluate("()=>{try{return !localStorage.wg_private_device_v1}catch(e){return e.name==='SecurityError'}}")
    print('PASS isolated iframe, 118 photos, lessons, daily, round trip, revocation')
    b.close()
