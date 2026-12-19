function basePath(value=''){
 if(value===''||value==='/')return '/'
 if(typeof value!=='string'||!/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\/?$/.test(value))throw Error('Invalid NW_BASE_PATH')
 return value.endsWith('/')?value:value+'/'
}
module.exports={basePath}
