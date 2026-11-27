// 學習歷程要上傳到哪裡。留空 = 只存在學生自己的瀏覽器（可用「下載紀錄」匯出）。
// backend 可選：'supabase'（PostgreSQL）。之後若改用學校的 MySQL，會新增 'api' 選項，網頁其他部分不用改。
window.AI_EDU_CONFIG = {
  backend: 'supabase',
  // Supabase 專案的 Project URL，例如 https://abcdefgh.supabase.co
  supabaseUrl: 'https://hspfxkgxdrrbajnvhjhp.supabase.co',
  // Supabase 的公開金鑰（publishable key，或舊版的 anon key）。
  // 這把金鑰本來就會公開在網頁裡；資料表的安全規則只允許它「新增」紀錄，無法讀取或刪除。
  // 千萬不要填 secret key 或 service_role key。
  supabaseKey: 'sb_publishable_e8dCayfbXPARQ7tLDK1o_w_ubi7zK27',
};
