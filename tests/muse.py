"""Two-way UI integration with disposable fixtures, no external credentials."""
import sys, shutil, hashlib
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which("chromium"))
    page=b.new_page(viewport={"width":390,"height":844},has_touch=True,is_mobile=True)
    page.set_default_timeout(15000)
    page.on('pageerror',lambda err: print(err))
    page.route("**/v1/**",lambda r:r.abort())
    page.add_init_script("""if(!sessionStorage.boot){sessionStorage.boot=1;
    localStorage.wg_favorites=JSON.stringify([{id:'f',createdAt:100,title:'Test',outfit:{bottomId:'one'}}]);
    localStorage.wg_timeline=JSON.stringify([{id:'d',createdAt:100,woreAt:100,note:'private',outfit:{bottomId:'one'}}]);
    localStorage.wg_notes=JSON.stringify([{id:'n',type:'idea',createdAt:100,text:'Test',source:'private'}]);localStorage.wg_closet=JSON.stringify([{id:'one',name:'長褲',category:'下著',notes:'private',image:document.createElement('canvas').toDataURL()}])}""")
    state={'revision':0,'items':[],'paired':False,'shared':{},'photos':None,'sharing':[]}
    def api(r):
        response={}
        if r.request.method=='POST':
            body=r.request.post_data_json
            if body['action'] in ['sync','images']:
                assert body['revision']==state['revision']
                state['revision']+=1
            if body['action']=='sync':state['items']=body['items']
            if 'shared' in body:
                assert 'private' not in str(body)
                state['shared']=body['shared']
                state['photos']=(state['photos'] or {}) if body['photos'] else None
                state['sharing']=list(body['shared'])+(['photos'] if body['photos'] else [])
            if body['action']=='images':
                for row in body['images']:
                    assert row['data'].startswith('data:image/jpeg;base64,')
                    state['photos'][row['id']]=hashlib.sha256(row['data'].encode()).hexdigest()
            if body['action']=='pair':
                response['token']='a'*64
                state['paired']=True
            if body['action']=='revoke':state['paired']=False
        r.fulfill(json={**state,**response})
    page.route("**/api/wardrobe",api)
    page.goto(sys.argv[1],wait_until='domcontentloaded')
    def tap(title):page.get_by_role('button',name=title,exact=True).first.click()
    tap("設定")
    panel=page.locator(".sync-panel")
    assert panel.bounding_box()["height"] < 90 and not panel.locator("input:visible").count()
    page.locator("summary").filter(has_text="私人衣櫥").first.click()
    page.locator("summary").filter(has_text="Muse 連接器").first.click()
    copy=page.get_by_role("button",name="複製配對指令",exact=True)
    copy.wait_for()
    assert copy.is_enabled()
    assert page.get_by_role("button",name="換發並複製新憑證").is_disabled()
    page.get_by_label("網站管理碼").fill("b"*64)
    tap("同意並啟用同步")
    page.get_by_text("同步完成",exact=False).first.wait_for()
    assert state["items"][0]["name"]=="長褲" and 'image' not in state['items'][0] and 'notes' not in state['items'][0]
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.on("dialog",lambda d:d.accept())
    page.evaluate("""Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}})""")
    page.locator("summary").filter(has_text="每日推薦、學習").first.click()
    tap("複製男裝學習指令")
    task=page.evaluate("window.copied")
    assert 'Threads' in task and 'Instagram' in task and 'b'*64 not in task
    copy.click()
    page.get_by_text("已複製不含憑證",exact=False).wait_for()
    prompt=page.evaluate("window.copied")
    assert "a"*64 not in prompt and "b"*64 not in prompt and not state["paired"]
    tap("換發並複製新憑證")
    page.get_by_text("已複製新憑證",exact=False).wait_for()
    assert page.evaluate("window.copied")=="a"*64
    copy.click()
    assert page.evaluate("window.copied")==prompt
    page.evaluate("()=>{navigator.clipboard.writeText=async()=>{throw Error('blocked')}}")
    copy.click()
    assert page.get_by_label("Muse 配對指令").input_value()==prompt
    tap("複製新憑證")
    secret=page.get_by_label("Muse 安全頁面專用憑證")
    assert secret.input_value()=="a"*64 and secret.get_attribute("type")=="password"
    tap("已貼上，清除此頁的憑證")
    assert not secret.count() and state['paired']
    tap("衣櫥")
    tap("設定")
    panel=page.locator(".sync-panel")
    assert panel.bounding_box()["height"] < 90 and not panel.locator("input:visible").count()
    page.locator("summary").filter(has_text="私人衣櫥").first.click()
    page.locator("summary").filter(has_text="Muse 連接器").first.click()
    copy.wait_for()
    assert not page.get_by_role("button",name="複製新憑證",exact=True).count()
    state['items'][0]['name']='黑色長褲'
    state['revision']+=1
    tap("立即同步")
    page.get_by_text('同步完成',exact=False).first.wait_for()
    assert not state['sharing']

    page.locator("summary").filter(has_text="分享範圍").first.click()
    page.locator("summary").filter(has_text="上次同步").first.click()
    for label in ["衣物照片","收藏穿搭","穿搭日曆","身形與偏好","學習知識庫"]:
        page.get_by_role('checkbox',name=label,exact=True).check()
    tap("套用並同步")
    page.get_by_text("衣物照片 1",exact=False).first.wait_for()
    assert len(state['sharing'])==5 and all(len(rows)==1 for rows in state['shared'].values())
    state['shared']['profile'][0]['height']=182
    state['revision']+=1
    tap("立即同步")
    page.wait_for_function("JSON.parse(localStorage.wg_profile).height===182")
    page.route("**/api/wardrobe",lambda r:r.fulfill(status=503,json={"error":"offline"}),times=1)
    tap("立即同步")
    page.get_by_text("將自動重試",exact=False).first.wait_for()
    page.get_by_text("同步完成",exact=False).first.wait_for()
    tap("取消全部額外分享")
    tap("套用並同步")
    page.get_by_text("同步完成",exact=False).first.wait_for()
    assert not state['sharing'] and page.evaluate('JSON.parse(localStorage.wg_notes)[0].source')=='private'
    tap("撤銷 Muse 權限")
    page.get_by_text("已撤銷 Muse 權限。").wait_for()
    assert not state['paired'] and not page.get_by_label('Muse 配對指令').count()
    tap("衣櫥")
    page.get_by_role("button",name="黑色長褲",exact=True).first.wait_for()
    print("PASS mobile upload, privacy, pairing, import and revoke")
    b.close()
