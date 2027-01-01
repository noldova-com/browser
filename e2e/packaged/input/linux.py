# @license
# Copyright (c) Noldova.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.

# Sends the steps it gets to the X display as a mouse and a keyboard do, and says which window is in front.
import ctypes, re, struct, subprocess, sys, time, zlib
from ctypes import c_void_p, c_int, c_ulong, POINTER
X = ctypes.CDLL('libX11.so.6'); T = ctypes.CDLL('libXtst.so.6')
X.XOpenDisplay.restype = c_void_p; X.XDefaultRootWindow.restype = c_ulong; X.XStringToKeysym.restype = c_ulong; X.XGetImage.restype = c_void_p
d = c_void_p(X.XOpenDisplay(None)); root = c_ulong(X.XDefaultRootWindow(d))
W = X.XDisplayWidth(d, 0); H = X.XDisplayHeight(d, 0)
NAMES = {':': 'colon', '/': 'slash', '.': 'period', '-': 'minus', 'enter': 'Return', 'left': 'Left'}
code = lambda n: X.XKeysymToKeycode(d, c_ulong(X.XStringToKeysym(NAMES.get(n, n).encode())))
def key(n, held):
    for h in held: T.XTestFakeKeyEvent(d, code(h), 1, 0)
    T.XTestFakeKeyEvent(d, code(n), 1, 0); T.XTestFakeKeyEvent(d, code(n), 0, 0)
    for h in held: T.XTestFakeKeyEvent(d, code(h), 0, 0)
    X.XSync(d, 0); time.sleep(0.03)
prop = lambda *t: subprocess.run(['xprop', *t], capture_output=True, text=True, check=True).stdout
def shot(name):
    im = X.XGetImage(d, root, 0, 0, W, H, c_ulong(0xffffffff), 2)
    data = ctypes.cast(im + 16, POINTER(c_void_p))[0]; line = ctypes.cast(im + 44, POINTER(c_int))[0]
    raw = ctypes.string_at(data, line * H); rows = bytearray()
    for y in range(0, H, 2):
        row = raw[y * line:y * line + W * 4]; o = bytearray(3 * len(row[0::8]))
        o[0::3] = row[2::8]; o[1::3] = row[1::8]; o[2::3] = row[0::8]; rows += b'\0' + o
    part = lambda t, b: struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b))
    w = len(raw[0:W * 4][0::8])
    open(name + '.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, (H + 1) // 2, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(bytes(rows))) + part(b'IEND', b''))
for step in sys.argv[1].split(' '):
    print('step', step, file=sys.stderr, flush=True)
    kind, a, b = (step.split(',') + ['', ''])[:3]
    if kind == 'move': T.XTestFakeMotionEvent(d, -1, int(a), int(b), c_ulong(0))
    if kind in ('down', 'up'): T.XTestFakeButtonEvent(d, 1, int(kind == 'down'), c_ulong(0))
    if kind == 'text':
        for c in a: key(c, ['Shift_L'] if c == ':' else [])
    if kind == 'key': key(a, [n for t, n in (('m', 'Control_L'), ('s', 'Shift_L'), ('a', 'Alt_L')) if t in b])
    if kind == 'front': print(prop('-id', re.search(r'0x[0-9a-f]+', prop('-root', '_NET_ACTIVE_WINDOW')).group(), 'WM_CLASS'))
    if kind == 'shot': shot(sys.argv[2])
    X.XSync(d, 0); time.sleep(0.05)
