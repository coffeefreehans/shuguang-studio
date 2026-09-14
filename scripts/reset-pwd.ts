import { getDb, findUserByEmail, updateUserPassword } from "../server/db";
import { hashPassword } from "../server/auth";

const args = process.argv.slice(2);
const email = args[0]?.trim()?.toLowerCase();
const newPassword = args[1]?.trim();

const db = getDb();

if (!email || !newPassword) {
  console.log("\n========================================================");
  console.log("【Rednote Studio 密码管理与查看工具】");
  console.log("========================================================");
  console.log("用法: npm run reset-pwd <邮箱> <新密码>");
  console.log("示例: npm run reset-pwd pay@test.com 123456\n");
  console.log("当前数据库 (data/rednote.db) 中已注册的用户列表：");
  
  const users = db.prepare("SELECT id, email, plan, created_at FROM users").all() as Array<{
    id: number;
    email: string;
    plan: string;
    created_at: string;
  }>;
  
  if (users.length === 0) {
    console.log("（数据库暂无用户，可在网页或 App 上直接点击注册）");
  } else {
    console.table(users);
  }
  console.log("========================================================\n");
  process.exit(0);
}

if (newPassword.length < 6) {
  console.error("错误: 新密码长度至少为 6 位");
  process.exit(1);
}

const user = findUserByEmail(email);
if (!user) {
  console.error(`错误: 未找到邮箱为 [${email}] 的用户。请检查输入或先在登录页注册。`);
  process.exit(1);
}

const { salt, hash } = hashPassword(newPassword);
updateUserPassword(user.id, hash, salt);

console.log("\n========================================================");
console.log(` 密码重置成功！`);
console.log(` 账号: ${user.email} (用户 ID: ${user.id})`);
console.log(` 新密码: ${newPassword}`);
console.log(" 现在你可以直接在网页端或安卓 App 上使用此新密码登录！");
console.log("========================================================\n");
