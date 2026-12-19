// Restrict this child to a kernel-assigned local port, without editing the frozen game.
'use strict';
const http=require('node:http');
const listen=http.Server.prototype.listen;
http.Server.prototype.listen=function(_port,_host,cb){
 this.once('listening',()=>process.stdout.write('PW_TIDE_READY '+this.address().port+'\n'));
 return listen.call(this,0,'127.0.0.1',cb);
};
require('./tide/server.js');
