export const NICKNAME_MAX = 20;

// 默认昵称取邮箱 @ 前面的部分
export const defaultNickname = (email) => email.split('@')[0].trim().slice(0, NICKNAME_MAX);
