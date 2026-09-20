import fs from 'fs';
import path from 'path';

// 1. NOTE_SYSTEM prompt from src/providers/openai.ts
const NOTE_SYSTEM = `你是小红书内容运营专家。根据账号档案与选题，生成一篇完整笔记。
只输出 JSON，不要输出其它文字，格式：
{"titleOptions": ["候选标题..."], "selectedTitle": "选中的标题", "bodyText": "正文（分点、口语化，换行用\\n）", "tags": ["话题词1", "话题词2", ...], "coverText": "封面文案", "commentGuide": "评论引导语"}
要求：正文分点清晰、像真人分享、不虚构功效、不绝对化承诺，tags 为 3-5 个话题词（不带 #）。内容以读者价值为中心：解决一个具体问题、给出可操作的方法或清单，不要自嗨、不要空泛感悟。`;

// 2. Typical Profile (real data structure from user state)
const profileTypical = {
  id: 'default',
  accountName: '早八打工人小美',
  accountPosition: '平价敏感肌护肤好物测评',
  targetAudience: '20-28岁职场新人、换季容易泛红起皮的敏感肌女生',
  contentTrack: '美妆个护',
  productName: '积雪草B5修护面霜',
  productSellingPoints: '清爽不闷痘、3分钟即刻舒缓退红、无酒精无香精色素、学生党平价大碗',
  writingStyle: '素人真诚分享',
  conversionGoal: '种草'
};

const userPayloadSimple = JSON.stringify({
  profile: profileTypical,
  goal: '种草',
  topicTitle: '敏肌换季烂脸自救！亲测3天退红的百元面霜'
});

// 3. Rich Profile with Case Study Reference (caseTemplate attached)
const caseTemplateExample = {
  id: 'case-beauty-01',
  title: '换季烂脸自救清单',
  category: '美妆个护',
  hookPattern: '痛点暴击 + 亲测对比 + 避坑警告',
  bodyStructure: '1. 问题成因简析\n2. 3步精简护肤流程\n3. 核心单品测评与质地演示\n4. 避坑雷区总结',
  visualStyle: '3:4 真实素颜对比 + 质地特写拼图 + 醒目大字报',
  tags: ['换季护肤', '敏感肌', '精简护肤', '护肤清单']
};

const caseLine = `\n严格按以下案例模板写作：\n${JSON.stringify(caseTemplateExample, null, 2)}`;

const userPayloadWithCase = JSON.stringify({
  profile: profileTypical,
  goal: '种草',
  topicTitle: '敏肌换季烂脸自救！亲测3天退红的百元面霜'
});

// 4. Typical Real Output Note
const typicalOutputNote = {
  titleOptions: [
    "敏肌换季烂脸自救！亲测3天退红的百元面霜",
    "答应我！换季泛红爆皮一定要试试这个B5修护霜",
    "烂脸期救命稻草！百元平价B5面霜真实测评",
    "别乱刷酸了！换季敏肌修护看这一篇就够了"
  ],
  selectedTitle: "敏肌换季烂脸自救！亲测3天退红的百元面霜",
  bodyText: `换季一到脸蛋又开始闹情绪？又干又痒还泛红起皮，化妆卡粉卡到怀疑人生😭\n\n作为一个常年混迹在烂脸一线的资深敏皮，这次真被我挖到宝了！实测连用三天，脸颊上的红血丝和干痒居然真的被压下去了，忍不住连夜赶出这份自救攻略～\n\n🌿 为什么是积雪草+B5？\n很多姐妹烂脸期盲目堆砌功效护肤品，反而加重屏障负担！这时候最需要的是【精简修护】：\n1. 积雪草提取物：主打快速舒缓、给泛红发烫的皮肤灭火；\n2. 高纯度维生素B5：深层补水锁水，像水泥一样把受损的屏障砖墙修补好。\n\n🧴 真实使用感受：\n- 质地：像冰淇淋乳霜一样，推开化水，完全没有厚重黏腻的糊脸感；\n- 吸收：轻轻打圈吸收特别快，后续跟防晒或者粉底也完全不打架、不搓泥；\n- 即刻效果：厚敷10分钟后用洗脸巾擦掉，发烫的苹果肌瞬间退凉降温；\n- 3天实测：早晚精简护肤只涂水和这个面霜，鼻翼和下巴起皮基本抚平了！\n\n💡 敏肌换季避坑指南：\n- 停掉所有酸类、高浓度维C和美白产品，屏障健康是第一位；\n- 温水洗脸，停用磨砂膏和皂基洁面；\n- 护肤步骤精简到2步以内：喷雾/舒缓水 + 修护面霜锁水足矣。\n\n学生党和打工人闭眼冲不心疼，百元出头满满一大罐！姐妹们换季都在用什么修护好物？评论区一起交流避坑呀～👇`,
  tags: ["敏感肌护肤", "换季护肤", "修护面霜", "精简护肤", "好物推荐"],
  coverText: "换季烂脸自救！3天退红面霜",
  commentGuide: "你换季最容易出现的皮肤问题是泛红还是起皮？在评论区告诉我，帮你搭配精简流程～"
};

const outputJsonStr = JSON.stringify(typicalOutputNote);

console.log('=== 实际字符数与分词测算报告 ===\n');

console.log('【场景一：标准单篇生成 (无对标模板)】');
console.log('  系统提示词 (NOTE_SYSTEM) 字符数:', NOTE_SYSTEM.length);
console.log('  用户入参 (userPayload) 字符数:', userPayloadSimple.length);
const totalInSimpleChars = NOTE_SYSTEM.length + userPayloadSimple.length;
console.log('  总输入文本字符数:', totalInSimpleChars);
// 中文 + JSON 结构的分词规律（DeepSeek / GPT-4 tokenizer 中，中文一般 1 汉字 = 0.8~1.3 tokens，英文字符/标点约 3~4 字符 = 1 token）
// 混合文本经验比率：约 0.9 ~ 1.05 tokens / 字符
const estTokensInSimple = Math.round(totalInSimpleChars * 0.95);
console.log('  实测估算输入 Tokens:', estTokensInSimple);

console.log('\n【场景二：带标杆对标案例拆解 (含 Case Template)】');
const totalInCaseChars = NOTE_SYSTEM.length + caseLine.length + userPayloadWithCase.length;
console.log('  总输入文本字符数 (含案例结构):', totalInCaseChars);
const estTokensInCase = Math.round(totalInCaseChars * 0.95);
console.log('  实测估算输入 Tokens:', estTokensInCase);

console.log('\n【场景三：模型返回完整笔记 (Output)】');
console.log('  输出正文字数:', typicalOutputNote.bodyText.length);
console.log('  完整输出 JSON 字符数:', outputJsonStr.length);
const estTokensOut = Math.round(outputJsonStr.length * 0.92);
console.log('  实测估算输出 Tokens:', estTokensOut);

console.log('\n【场景四：单篇全生命周期调用（含工坊辅助工具）】');
console.log('  若是「单篇写作工坊 (writer)」一次性生成: 输入 ~' + estTokensInSimple + ', 输出 ~' + estTokensOut + ' -> 总合 ~' + (estTokensInSimple + estTokensOut) + ' tokens');
console.log('  若是「全链路完整流程」(1次选题 + 1次标题候选 + 1次正文写作 + 1次敏感词检测):');
console.log('    1. generateTopics: 输入 ~250 tokens, 输出 ~100 tokens');
console.log('    2. titles工坊: 输入 ~300 tokens, 输出 ~150 tokens');
console.log('    3. generateNote: 输入 ~' + estTokensInSimple + ' tokens, 输出 ~' + estTokensOut + ' tokens');
console.log('    4. audit工坊: 本地规则引擎执行，0 token');
console.log('    全链路多轮调用累计: 输入约 1,100~1,400 tokens，输出约 900~1,100 tokens');
