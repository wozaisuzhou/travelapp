# TODO

## 邮件通知

- [ ] 募集行程被修改时，发邮件给已接受和等待回复的人（现在只有 App 内提示和红点）
- [ ] 接邮件服务，和 Supabase 迁移一起做

## 迁移到 Vercel + Supabase

- [ ] 决定现有账号和行程要不要搬过去（导入脚本：`scripts/import-sqlite.mjs`）
- [x] SQLite 改为 Postgres（代码完成，本地用 PGlite）
- [x] 建 Supabase 项目，`DATABASE_URL` 用 Transaction pooler 连接串，已在真实数据库上测过
- [x] 轮船航线和视频缓存改存数据库（水域瓦片放 /tmp）
- [ ] 频率限制从内存改为数据库
- [ ] 登录换成 Supabase Auth（邮箱验证、找回密码）
- [ ] 实测轮船航线计算的速度和内存
- [ ] 开 Vercel 账号并部署

## 上线前

- [x] 地点搜索和开车路线换成 Geoapify
- [ ] 火车路线、附近景点和酒店仍用公共服务（OpenRailRouting、Overpass）
- [ ] 管理员审核被举报的内容
- [ ] 隐私政策和使用条款

## 待决定

- [ ] “加入行程”改成点按钮弹出小菜单，代替顶部选择条
- [ ] 在桌面 Chrome 里试翻译功能；不行的话接翻译服务
- [ ] 写心得时自动保留草稿
