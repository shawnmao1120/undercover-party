"""Bounded request decoding, shared by the three public JSON API endpoints."""
import json, math, re

class BadRequest(ValueError):
    pass

def pairs(items):
    result={}
    for key,value in items:
        if key in result:
            raise BadRequest('請求欄位重複')
        result[key]=value
    return result

def invalid_constant(_):
    raise BadRequest('請求數值無效')

def check_tree(data):
    # Iterative depth and UTF-8 checks before any room/engine mutation.
    stack=[(data,0)]
    while stack:
        value,depth=stack.pop()
        if depth>32:raise BadRequest('請求資料層次過深')
        if isinstance(value,dict):
            for key,item in value.items():
                stack.extend(((key,depth+1),(item,depth+1)))
        elif isinstance(value,list):
            stack.extend((item,depth+1) for item in value)
        elif isinstance(value,str):
            try:value.encode('utf-8')
            except UnicodeError:raise BadRequest('請求文字格式錯誤') from None
        elif isinstance(value,float) and not math.isfinite(value):
            raise BadRequest('請求數值無效')

def read(handler,max_size,operation):
    # Chunked bodies aren't supported by this HTTP handler. Reject ambiguous
    # framing before reading or invoking any of the room engines.
    lengths=handler.headers.get_all('Content-Length') or []
    if handler.headers.get_all('Transfer-Encoding') or len(lengths)!=1 or not re.fullmatch(r'[0-9]{1,8}',lengths[0]):
        raise BadRequest('請求大小不合法')
    size=int(lengths[0])
    if not 0<size<=max_size:raise BadRequest('請求大小不合法')
    raw=handler.rfile.read(size)
    if len(raw)!=size:raise BadRequest('請求資料不完整')
    try:
        data=json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=invalid_constant)
    except BadRequest:raise
    except (ValueError,UnicodeError,RecursionError):raise BadRequest('請求 JSON 格式錯誤') from None
    if not isinstance(data,dict) or not isinstance(data.get(operation),str) or not data[operation]:
        raise BadRequest('請求格式不合法')
    check_tree(data)
    return data
