#!/usr/bin/env python3
"""Photographs every screen of the installed app as one demo account.

Usage: tour.py tour-customer|tour-worker|tour-supplier   (screenshots go to shots/)
Looks only: it opens screens by link and sends nothing. Long screens get extra
shots, scrolled down: name-1.png, name-2.png and so on.
"""
import json
import os
import subprocess
import sys
import time
import urllib.request

APP = 'com.buildom.app'
API = 'https://buildom-api.harshchaudhary.com.np/api/v1'
PHONES = {'customer': '9841000001', 'worker': '9811000001', 'supplier': '9821000001'}
ROLE = sys.argv[1].removeprefix('tour-')
os.makedirs('shots', exist_ok=True)


def adb(*args):
    return subprocess.run(['adb', *args], check=True, capture_output=True, timeout=60).stdout


def shell(command):
    return adb('shell', command)


def maestro(flow, *args):
    subprocess.run(['maestro', 'test', '--test-output-dir', 'shots/maestro', *args, f'.maestro/{flow}.yaml'], check=True)


def settled():
    """The screen once it stops changing (spinners keep it changing), or after 15 seconds."""
    time.sleep(2.5)
    last = adb('exec-out', 'screencap', '-p')
    for _ in range(12):
        time.sleep(1)
        now = adb('exec-out', 'screencap', '-p')
        if now == last:
            break
        last = now
    return last


def shoot(name, pages=4):
    last = None
    for n in range(1, pages + 1):
        image = settled()
        if image == last:
            break
        with open(f'shots/{ROLE}-{name}-{n}.png', 'wb') as f:
            f.write(image)
        last = image
        shell('input swipe 540 1750 540 650 700')
    print('shot', name, flush=True)


def visit(name, path, pages=4):
    shell(f"am start -W -a android.intent.action.VIEW -d 'buildom://{path}' {APP}")
    shoot(name, pages)


def call(path, token=None, body=None):
    request = urllib.request.Request(API + path, json.dumps(body).encode() if body else None, {
        'Content-Type': 'application/json', 'User-Agent': 'buildom-tour', **({'Authorization': f'Bearer {token}'} if token else {})})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


# A steady clock and a phone in Kathmandu.
shell('settings put global sysui_demo_allowed 1')
shell('am broadcast -a com.android.systemui.demo -e command enter')
shell('am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0941')
shell('am broadcast -a com.android.systemui.demo -e command notifications -e visible false')
adb('emu', 'geo', 'fix', '85.324', '27.717')

if ROLE == 'customer':
    shell(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1')
    time.sleep(20)
    for name in ('welcome', 'login', 'signup', 'forgot'):
        visit(name, f'/{name}')

maestro('tour-login', '-e', f'PHONE={PHONES[ROLE]}')
# Only after logging in: hideKeyboard presses Back when there is no keyboard. Keeps it from covering the screens.
shell('settings put secure show_ime_with_hard_keyboard 0')
for permission in ('ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS'):
    shell(f'pm grant {APP} android.permission.{permission} || true')

token = call('/auth/login', body={'phone': PHONES[ROLE], 'password': 'buildom123'})['accessToken']
shared = [('edit-profile', '/edit-profile'), ('change-password', '/change-password'), ('notifications', '/notifications'),
          ('invite', '/invite'), ('support', '/support')]

if ROLE == 'supplier':
    shop = call('/shop', token)
    products = shop.get('products') or []
    screens = [('home-orders', '/supplier/orders'), ('products', '/supplier/products'), ('account', '/supplier/account'),
               ('product-new', '/product'), ('shop-profile', '/shop-profile'), ('shop-reviews', f"/shop-reviews/{shop['id']}")]
    if products:
        screens.insert(4, ('product-edit', f"/product?id={products[0]['id']}"))
else:
    bookings = call('/bookings', token)
    done = next((b for b in bookings if b['status'] == 'COMPLETED'), bookings[0])
    product = call('/materials', token)['items'][0]
    common = [(f"booking-{b['status'].lower()}", f"/booking/{b['id']}") for b in {b['status']: b for b in bookings}.values()]
    common += [('chat', f"/chat/{done['id']}"), ('receipt', f"/receipt/{done['id']}"), ('materials', '/materials'),
               ('shop', f"/shop/{product['shopId']}"), ('orders', '/orders'), ('saved', '/saved'), ('addresses', '/addresses')]
    if ROLE == 'customer':
        worker = done['workerId']
        jobs = call('/jobs/mine', token)
        screens = [('home', '/customer/home'), ('jobs', '/customer/jobs'), ('bookings', '/customer/bookings'), ('account', '/customer/account'),
                   ('search', '/search'), ('provider', f'/provider/{worker}'), ('reviews', f'/reviews/{worker}'), ('book', f'/book/{worker}'),
                   ('post-job', '/post-job'), ('post-build', '/post-job?kind=build'), ('projects', '/projects'), ('project-new', '/projects/new')]
        screens += [(f"job-{j['status'].lower()}", f"/job/{j['id']}") for j in {j['status']: j for j in jobs}.values()] + common
    else:
        screens = [('jobs', '/worker/jobs'), ('bookings', '/worker/bookings'), ('earnings', '/worker/earnings'), ('account', '/worker/account'),
                   ('work-profile', '/work-profile'), ('verification', '/verification'), ('portfolio', '/portfolio'), ('my-quotes', '/my-quotes')]
        screens += [s for s in common if s[0].startswith('booking') or s[0] == 'chat']

failed = []
for name, path in screens + shared:
    try:
        visit(name, path)
    except Exception as error:  # one bad screen must not hide the rest
        failed.append(name)
        print('FAILED', name, error, flush=True)

if ROLE == 'customer':
    shell(f"am start -W -a android.intent.action.VIEW -d 'buildom:///shop/{product['shopId']}' {APP}")
    time.sleep(5)
    try:
        maestro('tour-cart')
        shoot('checkout')
    except Exception as error:
        failed.append('checkout')
        print('FAILED checkout', error, flush=True)
    visit('missing-page', '/does-not-exist')

sys.exit(f'Failed: {failed}' if failed else 0)
