const readline=require('node:readline');
const {presence,act,sweep,settlements,acknowledge}=require('./server');
setInterval(sweep,1000).unref();
readline.createInterface({input:process.stdin}).on('line',line=>{let result;try{const msg=JSON.parse(line);acknowledge(msg.ack||[]);result=act(msg.data)}catch(e){result={error:e.message,roomStatus121:e.roomStatus121}}process.stdout.write(JSON.stringify({result,presence:presence(),settlements:settlements()})+'\n')});
