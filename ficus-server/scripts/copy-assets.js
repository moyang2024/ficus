// tsc 不会拷贝 .sql，构建后手动放到 dist/db/，使 migrate() 能在 dist 下读到
const fs = require('fs')
const path = require('path')
fs.mkdirSync(path.join('dist', 'db'), { recursive: true })
fs.copyFileSync(path.join('src', 'db', 'schema.sql'), path.join('dist', 'db', 'schema.sql'))
console.log('copied schema.sql -> dist/db/schema.sql')
