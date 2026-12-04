"""Seed an isolated demo workspace through the real API. Standard library only."""
import json, os, re, time, urllib.parse, urllib.request, uuid
base=os.environ.get('API_URL','http://localhost:8080/api')
def call(path,body=None,token=None):
    headers={'Content-Type':'application/json', 'X-Session-Mode':'bearer'}
    if token: headers['Authorization']='Bearer '+token
    with urllib.request.urlopen(urllib.request.Request(base+path,headers=headers,data=None if body is None else json.dumps(body).encode())) as response: return json.load(response)
email=f'demo-{uuid.uuid4().hex[:8]}@example.test'; password='Demo-'+uuid.uuid4().hex
if urllib.parse.urlsplit(base).hostname not in ('localhost', '127.0.0.1', '::1'):
    raise SystemExit('Start the local backend and Mailpit before seeding a demo workspace.')
delivery = call('/auth/register', {'email': email})
if not delivery.get('localInbox'):
    raise SystemExit('Enable PASSWORD_RESET_LOCAL_INBOX for local demo seeding.')
inbox = 'http://localhost:8025/api/v1'
query = urllib.parse.urlencode({'query': f'to:{email}'})
confirmation = None
for _ in range(15):
    with urllib.request.urlopen(f'{inbox}/search?{query}') as response:
        messages = json.load(response)['messages']
    if messages:
        message_id = messages[0]['ID']
        with urllib.request.urlopen(f'{inbox}/message/{message_id}') as response:
            message = json.load(response)
        confirmation = re.search(r'/confirm-email#([A-Za-z0-9_-]{43})', message['Text'])
        if confirmation:
            break
    time.sleep(1)
if not confirmation:
    raise SystemExit('The local confirmation email did not arrive.')
session = call('/auth/confirm-registration', {'token': confirmation[1], 'name': 'Demo owner', 'password': password})
token = session['token']
r=call('/manage/restaurants',{'name':'Spice Route'},token)['id']
comments=[(5,'The biryani was excellent and service was quick.','en'),(2,'খাবার ভালো ছিল কিন্তু পরিবেশন করতে অনেক দেরি হয়েছে।','bn'),(3,'Food bhalo chilo but wait onek beshi.','mixed'),(5,'Friendly staff and a clean dining area.','en'),(4,'পরিবেশ সুন্দর, খাবারও ভালো।','bn'),(2,'AC kaj korchilo na, onek gorom chilo.','mixed'),(4,'','en')]
for name in ['Dhanmondi','Gulshan','Uttara','Bashundhara']:
    b=call('/manage/branches',{'restaurantId':r,'name':name},token)['id']
    for i in range(1,5): call('/manage/tables',{'branchId':b,'name':f'T-{i:02}'},token)
    tables=call('/manage/tables/'+b,token=token)
    for i,(rating,comment,language) in enumerate(comments): call('/public/feedback/'+tables[i%len(tables)]['token'],{'rating':rating,'comment':comment,'language':language})
print('Demo login:',email,password)
