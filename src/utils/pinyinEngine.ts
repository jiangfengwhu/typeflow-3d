/**
 * Offline Chinese Pinyin IME Engine (zero network, zero external dependencies).
 * Supports single-syllable lookup across ~400 standard Mandarin syllables,
 * multi-syllable word/phrase matching, greedy segmentation for arbitrary sentences,
 * and prefix suggestions.
 */

const PHRASE_DICT: Record<string, string[]> = {
  nihao: ['你好', '拟好'],
  nihaoma: ['你好吗'],
  nimen: ['你们'],
  women: ['我们'],
  tamen: ['他们', '她们', '它们'],
  woxihuan: ['我喜欢'],
  woaini: ['我爱你'],
  woxiang: ['我想'],
  daziji: ['打字机'],
  xiaohongshu: ['小红书'],
  shouzhang: ['手账', '手帐'],
  taideng: ['台灯'],
  yuedeng: ['月灯'],
  yedeng: ['夜灯'],
  guangshu: ['光束'],
  dengguang: ['灯光'],
  youmo: ['油墨', '幽默'],
  caihong: ['彩虹'],
  zhizhang: ['纸张'],
  jianpan: ['键盘'],
  jianmao: ['键帽'],
  fugu: ['复古'],
  jixie: ['机械'],
  yinxiao: ['音效'],
  ziti: ['字体'],
  tiezhi: ['贴纸'],
  tietu: ['贴图'],
  yinzhag: ['印章'],
  yinzhang: ['印章'],
  shijian: ['时间', '事件', '实践'],
  jintian: ['今天'],
  mingtian: ['明天'],
  zuotian: ['昨天'],
  xianzai: ['现在'],
  zaoshang: ['早上'],
  zhongwu: ['中午'],
  xiawu: ['下午'],
  wanshang: ['晚上'],
  shenye: ['深夜'],
  zaoan: ['早安'],
  wuan: ['午安'],
  wanan: ['晚安'],
  kuaile: ['快乐'],
  kaixin: ['开心'],
  xingfu: ['幸福'],
  wenrou: ['温柔'],
  langman: ['浪漫'],
  meihao: ['美好'],
  zhiyu: ['治愈'],
  xihuan: ['喜欢'],
  xiangnian: ['想念'],
  huainian: ['怀念'],
  yujian: ['遇见'],
  qidai: ['期待'],
  xinyuan: ['心愿'],
  mengxiang: ['梦想'],
  linggan: ['灵感'],
  suiyue: ['岁月'],
  renjian: ['人间'],
  fengjing: ['风景'],
  shijie: ['世界'],
  chengshi: ['城市'],
  haiyang: ['海洋'],
  senlin: ['森林'],
  yueliang: ['月亮'],
  xingxing: ['星星'],
  xingguang: ['星光'],
  yangguang: ['阳光'],
  weifeng: ['微风'],
  xiayu: ['下雨'],
  chuntian: ['春天'],
  xiatian: ['夏天'],
  qiutian: ['秋天'],
  dongtian: ['冬天'],
  yinghua: ['樱花'],
  huaduo: ['花朵'],
  shuye: ['树叶'],
  kafei: ['咖啡'],
  naicha: ['奶茶'],
  dangao: ['蛋糕'],
  meishi: ['美食'],
  riji: ['日记'],
  qingshu: ['情书'],
  biji: ['笔记'],
  jilu: ['记录'],
  fenxiang: ['分享'],
  tuwen: ['图文'],
  gushi: ['故事'],
  shige: ['诗歌'],
  wenzi: ['文字'],
  xinqing: ['心情'],
  shenghuo: ['生活'],
  gongzuo: ['工作'],
  xuexi: ['学习'],
  yinyue: ['音乐'],
  dianying: ['电影'],
  lvxing: ['旅行'],
  pengyou: ['朋友'],
  jiaren: ['家人'],
  maomi: ['猫咪'],
  xiaogou: ['小狗'],
  xiexie: ['谢谢'],
  duibuqi: ['对不起'],
  meiguanxi: ['没关系'],
  jiayou: ['加油'],
  zhufu: ['祝福'],
  pingan: ['平安'],
  shunli: ['顺利'],
  zhenhao: ['真好'],
  haokan: ['好看'],
  keai: ['可爱'],
  kuxuan: ['酷炫'],
  piaoliang: ['漂亮'],
  zhigan: ['质感'],
  zhenshi: ['真实'],
  tebie: ['特别'],
  feichang: ['非常'],
  keyi: ['可以'],
  meiyou: ['没有'],
  shenme: ['什么'],
  weishenme: ['为什么'],
  zenme: ['怎么'],
  zheli: ['这里'],
  nali: ['那里'],
  yige: ['一个'],
  yixie: ['一些'],
  yiqi: ['一起'],
  yizh: ['一直'],
  yizhi: ['一直'],
  yinwei: ['因为'],
  suoyi: ['所以'],
  danshi: ['但是'],
  ruguo: ['如果'],
  huozhe: ['或者'],
  suiran: ['虽然'],
  haishi: ['还是'],
  jiushi: ['就是'],
  ziji: ['自己'],
  dajia: ['大家'],
  meitian: ['每天'],
  yihou: ['以后'],
  yiqian: ['以前'],
  gangcai: ['刚才'],
  mashang: ['马上'],
  manman: ['慢慢'],
  jingjing: ['静静'],
  qingqing: ['轻轻'],
  huahua: ['画画', '花花'],
  xiezi: ['写字'],
  dazi: ['打字'],
  tingge: ['听歌'],
  kanshu: ['看书'],
  hecha: ['喝茶'],
  sanbu: ['散步'],
  shuijiao: ['睡觉'],
  qichuang: ['起床'],
  chifan: ['吃饭'],
  bianqian: ['便签'],
  zhijian: ['纸笺', '指尖'],
  luomo: ['落墨'],
  guangying: ['光影'],
  shuxie: ['书写'],
  chunfeng: ['春风'],
  yewan: ['夜晚'],
  xingkong: ['星空'],
  yunhai: ['云海'],
  shanhai: ['山海'],
  wanhui: ['晚风'],
  wanfeng: ['晚风'],
  qingchen: ['清晨'],
  huanghun: ['黄昏'],
  shiguang: ['时光'],
  niannian: ['念念'],
  anhao: ['安好'],
};

const SYLLABLE_DICT: Record<string, string> = {
  a: '啊阿呵吖腌',
  ai: '爱哀矮挨哎埃癌艾碍',
  an: '安按暗岸案氨俺胺鞍',
  ang: '昂盎肮',
  ao: '奥傲熬凹袄澳翱懊',
  ba: '把八吧爸巴拔霸罢芭疤坝靶',
  bai: '白百摆败拜柏掰稗',
  ban: '半办班般版板伴扮斑搬颁瓣',
  bang: '帮棒榜绑旁邦磅膀傍',
  bao: '包报保宝抱薄暴爆饱剥堡胞',
  bei: '被北背杯备倍悲贝碑辈卑惫',
  ben: '本奔笨苯夯',
  beng: '崩蹦泵绷迸',
  bi: '比笔必币闭毕壁避鼻碧逼彼蔽',
  bian: '边变便编遍辩辨鞭贬扁辫',
  biao: '表标标飙膘婊',
  bie: '别憋鳖瘪',
  bin: '宾滨彬斌濒缤鬓',
  bing: '并病兵冰饼柄丙秉屏',
  bo: '波博播拨薄泊勃搏伯玻剥菠',
  bu: '不部步布补捕怖埔簿卜',
  ca: '擦拆嚓',
  cai: '才采彩菜猜财材裁踩蔡',
  can: '参残餐惨灿惭蚕',
  cang: '藏仓苍沧舱',
  cao: '草操曹槽糙',
  ce: '测策册侧厕',
  cen: '参岑涔',
  ceng: '曾层蹭',
  cha: '查差茶插察叉岔刹茬',
  chai: '拆柴钗差',
  chan: '产缠禅颤蝉馋铲搀阐',
  chang: '长常场唱厂畅尝肠倡敞偿',
  chao: '超朝潮炒吵抄巢嘲钞',
  che: '车彻撤扯澈掣',
  chen: '沉晨尘陈称衬趁臣辰',
  cheng: '成城程称乘承诚呈撑橙澄惩',
  chi: '吃持迟池尺赤翅齿耻痴驰斥',
  chong: '冲重充虫崇宠涌',
  chou: '抽愁筹丑臭仇酬稠绸',
  chu: '出初处除楚触储厨础畜雏',
  chuai: '揣踹',
  chuan: '传穿船川串喘椽',
  chuang: '窗创床闯疮',
  chui: '吹垂锤炊椎',
  chun: '春纯唇醇蠢椿',
  chuo: '戳绰辍',
  ci: '次此词辞刺磁瓷慈雌赐伺',
  cong: '从聪匆葱丛囱',
  cou: '凑',
  cu: '粗促醋簇卒',
  cuan: '窜攒篡',
  cui: '脆翠催摧粹璀',
  cun: '村存寸蹲',
  cuo: '错措搓撮挫',
  da: '大打达答搭瘩嗒',
  dai: '带代待袋戴呆贷逮歹怠',
  dan: '但单淡蛋担弹旦诞胆丹耽',
  dang: '当党档挡荡铛',
  dao: '到道导倒岛刀盗稻悼蹈捣',
  de: '的地得德',
  dei: '得',
  deng: '等灯登邓澄凳瞪',
  di: '的地第低底递弟帝滴敌抵笛',
  dian: '点电店典垫颠殿淀惦奠',
  diao: '掉调吊雕钓叼',
  die: '蝶跌叠爹碟谍',
  ding: '定顶订丁盯钉鼎叮',
  diu: '丢',
  dong: '东动冬懂洞冻董栋咚',
  dou: '都斗豆抖逗兜陡',
  du: '度读独都毒督渡肚堵赌镀杜',
  duan: '段短断端锻缎',
  dui: '对队堆兑敦',
  dun: '顿盾蹲炖吨钝遁',
  duo: '多朵躲夺堕度舵惰哆',
  e: '额饿恶俄鹅哦阿娥扼愕',
  en: '恩嗯摁',
  er: '而二儿耳尔饵贰',
  fa: '发法罚乏伐阀筏珐',
  fan: '反饭繁翻凡范烦返泛犯帆贩',
  fang: '方放房防访仿芳纺妨坊',
  fei: '飞非费肥废肺啡菲匪沸',
  fen: '分份粉纷氛奋愤芬坟焚',
  feng: '风丰封峰锋蜂缝逢疯枫凤奉',
  fo: '佛',
  fou: '否',
  fu: '服复福副富负附付父夫妇扶浮符幅抚府赴肤赋',
  ga: '嘎尬咖',
  gai: '该改盖概钙丐',
  gan: '感干敢赶甘肝杆柑尴竿',
  gang: '刚港钢岗纲缸杠',
  gao: '高告搞稿膏糕告镐羔',
  ge: '个各歌哥格割革隔鸽阁戈搁',
  gei: '给',
  gen: '跟根亘哏',
  geng: '更耕梗耿颈羹',
  gong: '工公功共供攻宫弓恭贡躬',
  gou: '够购构狗沟勾钩垢苟',
  gu: '古故顾固鼓骨姑孤估谷股雇菇',
  gua: '挂瓜刮寡卦褂',
  guai: '怪乖拐',
  guan: '关管观官馆惯冠贯灌罐',
  guang: '光广逛',
  gui: '归贵规鬼桂轨柜跪瑰龟诡',
  gun: '滚棍',
  guo: '国过果锅郭裹廓',
  ha: '哈蛤铪',
  hai: '还海害孩嗨骇骸亥',
  han: '汉寒含喊汗韩旱涵函焊罕翰',
  hang: '行航杭巷夯',
  hao: '好号毫豪耗浩皓壕郝',
  he: '和河合喝何核盒荷贺赫鹤禾',
  hei: '黑嘿',
  hen: '很恨狠痕',
  heng: '横恒衡哼亨',
  hong: '红虹宏洪轰鸿烘弘哄',
  hou: '后候厚猴喉吼侯',
  hu: '和湖护呼户互胡虎忽糊狐壶弧琥',
  hua: '花话画华化划滑哗桦',
  huai: '怀坏淮徊踝',
  huan: '欢换还环缓唤幻患焕涣痪',
  huang: '黄荒皇慌晃煌谎凰磺簧',
  hui: '会回挥灰辉汇毁惠慧悔绘徽恢',
  hun: '婚混魂昏浑荤',
  huo: '活火或货获伙惑霍豁祸',
  ji: '机记及几极集级己计既纪技际季寄激积迹绩击鸡疾寂肌吉辑剂',
  jia: '家加假价架佳嘉驾嫁夹颊甲贾',
  jian: '见间件建简坚减检渐健剑尖兼肩剪监键煎笺拣',
  jiang: '将讲江降奖姜匠僵酱浆疆',
  jiao: '叫教交角觉脚较焦胶骄娇浇搅轿嚼狡',
  jie: '接节解界结姐借街介届洁捷戒阶劫杰竭截',
  jin: '进今金近紧尽仅禁巾津筋锦谨晋浸',
  jing: '经精静京景惊境镜敬净竟竞警井径晶颈鲸',
  jiong: '窘炯迥',
  jiu: '就九久酒旧救究纠舅灸疚',
  ju: '具据局举句居剧巨聚距拒俱菊橘拘驹锯',
  juan: '卷捐倦眷绢圈',
  jue: '觉决绝掘爵倔诀蕨',
  jun: '军君均俊菌峻骏钧',
  ka: '卡咖喀咔',
  kai: '开凯楷慨揩',
  kan: '看刊砍堪勘坎槛',
  kang: '康抗扛慷炕糠',
  kao: '考靠烤拷铐',
  ke: '可科客课刻克颗渴壳咳棵苛磕',
  ken: '肯恳啃垦',
  keng: '坑吭',
  kong: '空控恐孔',
  kou: '口扣叩寇抠',
  ku: '苦哭酷库裤枯窟',
  kua: '夸跨垮挎胯',
  kuai: '快块筷会脍',
  kuan: '宽款髋',
  kuang: '况狂矿框旷筐眶',
  kui: '亏愧溃窥盔魁葵馈',
  kun: '困昆捆坤鲲',
  kuo: '扩阔括廓',
  la: '拉啦辣蜡落腊垃喇',
  lai: '来赖莱睐',
  lan: '蓝兰懒烂拦篮览栏揽缆澜',
  lang: '浪朗狼廊郎琅榔',
  lao: '老劳牢捞姥涝烙唠',
  le: '了乐勒肋',
  lei: '类累泪雷蕾垒勒肋擂',
  leng: '冷愣棱',
  li: '里理力立离利历丽礼例励粒黎璃李梨厘厉隶栗俐',
  lia: '俩',
  lian: '连联脸练恋莲怜廉链炼敛',
  liang: '两量亮良凉粮梁辆谅晾',
  liao: '了料聊疗辽寥僚撩缭',
  lie: '列烈裂猎劣冽咧',
  lin: '林临邻淋琳磷鳞凛赁',
  ling: '灵领令零另岭凌铃龄玲伶陵聆',
  liu: '流留六刘柳溜硫榴馏',
  long: '龙隆笼拢聋咙垄',
  lou: '楼漏露陋搂篓',
  lu: '路录陆露绿鹿炉卢芦鲁碌麓卤',
  lv: '绿旅律虑滤率履屡铝驴氯',
  luan: '乱卵峦挛鸾',
  lue: '略掠',
  lun: '论轮伦仑沦纶',
  luo: '落罗洛络螺逻萝裸骆锣',
  ma: '吗妈马麻码骂嘛玛蚂',
  mai: '买卖迈麦埋脉',
  man: '满慢漫曼瞒蛮馒蔓',
  mang: '忙盲茫芒莽',
  mao: '猫毛冒帽贸貌矛茂锚茅',
  me: '么麽',
  mei: '没每美眉梅妹媒煤枚魅玫霉镁',
  men: '们门闷焖',
  meng: '梦猛蒙盟萌孟朦',
  mi: '米密迷秘蜜觅弥谜眯靡',
  mian: '面棉免眠绵勉缅冕',
  miao: '秒妙苗描庙瞄渺',
  mie: '灭蔑咩',
  min: '民敏闽悯抿皿',
  ming: '明名命鸣铭冥茗',
  miu: '谬',
  mo: '墨默模末磨莫摸魔膜陌沫蘑摩',
  mou: '某谋眸',
  mu: '目木母幕墓牧慕暮穆姆沐',
  na: '那拿哪纳呐娜钠',
  nai: '奶耐乃奈氖',
  nan: '难南男暖楠喃',
  nang: '囊囔',
  nao: '脑闹恼挠瑙',
  ne: '呢哪呐',
  nei: '内那哪馁',
  nen: '嫩',
  neng: '能',
  ni: '你呢泥拟逆尼妮腻匿霓',
  nian: '年念粘燃捻碾撵',
  niang: '娘酿',
  niao: '鸟尿袅',
  nie: '捏聂孽镍镊',
  nin: '您',
  ning: '宁凝柠拧狞',
  niu: '牛扭纽钮拗',
  nong: '农浓弄脓',
  nu: '怒努奴弩',
  nv: '女暖钕',
  nuan: '暖',
  nue: '虐疟',
  nuo: '诺挪懦糯',
  o: '哦喔噢',
  ou: '偶欧呕鸥藕沤',
  pa: '怕爬帕趴啪琶葩',
  pai: '排拍派牌徘湃',
  pan: '盘判盼攀畔叛潘胖',
  pang: '旁胖庞磅膀滂',
  pao: '跑泡抛炮袍刨咆',
  pei: '配陪培佩赔胚沛裴',
  pen: '喷盆',
  peng: '朋碰捧棚彭蓬膨烹澎',
  pi: '批皮疲脾匹披劈辟啤僻屁媲',
  pian: '片篇偏骗便翩',
  piao: '票飘漂瓢嫖',
  pie: '撇瞥',
  pin: '品拼贫频聘苹PIN',
  ping: '平评瓶凭屏苹萍坪乒',
  po: '破迫坡泼颇婆魄泊',
  pou: '剖',
  pu: '普铺谱朴葡浦扑瀑菩蒲',
  qi: '起其期气七器齐奇企弃启旗棋妻欺漆骑泣祈栖戚岂',
  qia: '恰卡掐洽',
  qian: '前千钱浅签欠迁谦牵铅潜嵌纤虔',
  qiang: '强抢墙枪腔呛锵',
  qiao: '桥敲巧悄乔侨翘瞧壳鞘撬',
  qie: '切且窃茄怯惬',
  qin: '亲琴勤侵秦禽寝芹沁',
  qing: '清轻情青请晴倾庆氢卿擎顷',
  qiong: '穷琼穹',
  qiu: '秋求球丘囚酋邱',
  qu: '去区取趣曲趋驱渠屈躯娶祛',
  quan: '全权圈泉劝拳犬券痊诠',
  que: '却确缺雀鹊瘸榷',
  qun: '群裙',
  ran: '然燃染冉髯',
  rang: '让壤攘嚷',
  rao: '绕扰饶',
  re: '热惹若',
  ren: '人认任忍仁刃韧纫壬',
  reng: '仍扔',
  ri: '日',
  rong: '容融荣绒熔溶蓉茸冗',
  rou: '柔肉揉糅',
  ru: '如入乳儒辱茹汝褥',
  ruan: '软阮',
  rui: '瑞锐蕊睿',
  run: '润闰',
  ruo: '若弱',
  sa: '洒撒萨飒',
  sai: '赛塞腮鳃',
  san: '三散伞叁',
  sang: '桑丧嗓',
  sao: '扫骚嫂噪搔',
  se: '色涩瑟塞',
  sen: '森',
  seng: '僧',
  sha: '沙杀纱傻啥刹煞厦',
  shai: '晒筛',
  shan: '山善闪衫扇删杉珊擅陕赡膳',
  shang: '上商伤赏尚赏裳晌',
  shao: '少烧稍梢哨绍召勺邵',
  she: '社设射涉舍舌蛇摄奢赦',
  shen: '深身神什审申伸甚沉慎肾绅',
  sheng: '生声省升胜剩盛圣绳牲甥',
  shi: '是时十使事世实市始室师式视试诗石史食识势失适湿拾释狮誓柿',
  shou: '手受收首守售瘦寿兽授狩',
  shu: '书数树属术述熟舒疏输叔鼠暑署束竖殊抒枢梳蔬',
  shua: '刷耍',
  shuai: '帅摔衰甩率',
  shuan: '拴栓',
  shuang: '双爽霜',
  shui: '水谁睡税说',
  shun: '顺瞬吮',
  shuo: '说硕烁朔',
  si: '四思斯司死丝私似寺饲撕肆嘶',
  song: '送松宋颂耸讼诵',
  sou: '搜艘嗽叟',
  su: '素速诉苏俗宿塑肃酥溯粟',
  suan: '算酸蒜',
  sui: '岁随碎虽遂髓穗隧',
  sun: '损孙笋榫',
  suo: '所缩锁索梭琐嗦',
  ta: '他她它踏塔塌拓榻',
  tai: '太台态抬泰胎苔汰钛',
  tan: '谈弹探叹炭坛滩贪摊坦毯痰',
  tang: '糖汤堂躺唐趟烫塘棠',
  tao: '套逃桃讨陶涛掏淘萄滔',
  te: '特忑',
  teng: '疼腾藤誊',
  ti: '提体题替梯踢啼剔屉剃涕',
  tian: '天田甜添填舔恬',
  tiao: '条跳挑调眺迢',
  tie: '贴铁帖',
  ting: '听停庭厅挺亭艇廷霆',
  tong: '同通痛统童铜桶筒彤桐瞳',
  tou: '头透投偷',
  tu: '图土突途涂徒兔吐秃凸屠',
  tuan: '团湍',
  tui: '推退腿颓褪蜕',
  tun: '吞屯囤豚臀',
  tuo: '托脱拖妥拓驼椭唾',
  wa: '挖瓦娃哇洼蛙袜',
  wai: '外歪',
  wan: '晚完万玩弯碗湾挽婉顽丸腕蔓',
  wang: '望网王往忘旺汪亡妄枉',
  wei: '为位微未味唯伟维围危卫尾委威慰胃谓伪苇纬萎蔚',
  wen: '文问温闻稳吻纹蚊瘟紊',
  weng: '翁嗡瓮',
  wo: '我握窝卧蜗涡沃喔',
  wu: '无五物务武午舞屋误悟雾乌吴污勿伍侮捂坞巫梧',
  xi: '西喜息细习洗戏希系吸昔惜稀夕席袭溪锡膝熙熄悉曦',
  xia: '下夏吓瞎狭霞峡侠辖暇匣虾',
  xian: '先现线显限险鲜县闲仙献贤弦咸衔掀腺嫌纤宪',
  xiang: '想向像香相响享乡项箱象详祥翔巷橡厢',
  xiao: '小笑消校晓效销肖宵萧削啸嚣潇',
  xie: '写些鞋谢协斜歇卸携邪胁谐械泄屑蟹',
  xin: '心新信欣辛薪锌芯馨欣衅',
  xing: '行星兴性形型醒幸姓杏刑腥猩',
  xiong: '兄胸雄熊凶汹',
  xiu: '修休秀袖绣羞朽嗅锈',
  xu: '需许续序虚须徐蓄叙绪旭恤絮',
  xuan: '选宣旋悬玄轩喧渲绚眩',
  xue: '学雪血削穴靴薛',
  xun: '寻讯训巡迅询循熏勋旬驯逊',
  ya: '呀亚压雅牙押芽鸭崖哑鸦丫',
  yan: '眼言演烟严研颜验延沿炎盐岩燕宴艳厌掩咽砚雁檐焰',
  yang: '样阳洋养扬央杨羊氧仰痒漾',
  yao: '要药摇咬腰遥邀耀窑谣妖姚肴',
  ye: '也夜业叶野爷页液椰冶曳',
  yi: '一以已意易义艺议移益亿医依仪遗疑衣译亦异宜乙抑翼逸怡毅忆椅疫',
  yin: '因音引银印阴隐饮吟殷瘾荫姻',
  ying: '应影英迎营硬映樱盈鹰莹赢婴颖',
  yo: '哟唷',
  yong: '用永勇拥泳涌咏庸佣踊',
  you: '有又由游友优右油邮尤犹幼诱忧悠幽釉',
  yu: '与于语雨鱼玉育遇预余宇欲愈域愉羽浴御寓渔娱愚誉裕郁喻屿',
  yuan: '元原远院愿园员圆源缘援怨渊冤袁猿',
  yue: '月越约悦阅乐跃岳粤钥',
  yun: '云运允韵晕孕匀蕴陨',
  za: '杂砸咱扎咋',
  zai: '在再载灾栽宰崽',
  zan: '赞咱暂攒',
  zang: '脏葬藏赃',
  zao: '早造遭糟澡噪灶枣燥躁',
  ze: '则责择泽仄',
  zei: '贼',
  zen: '怎',
  zeng: '增曾赠憎',
  zha: '扎炸查渣眨榨闸栅诈',
  zhai: '摘窄债宅斋寨',
  zhan: '展站战占斩沾粘盏崭瞻绽颤',
  zhang: '张长章掌账涨障丈帐杖彰樟',
  zhao: '找照招着朝赵召兆罩沼昭',
  zhe: '这着者折哲遮蔗辙浙',
  zhen: '真针阵震镇珍振诊枕贞斟臻',
  zheng: '正政整争证征症挣蒸睁筝郑',
  zhi: '之只知直制至指治值质志纸置职植枝止执旨脂织滞芝汁秩帜挚',
  zhong: '中重种众终钟忠肿仲衷',
  zhou: '周洲舟昼骤轴肘皱粥咒',
  zhu: '主住注助著筑柱珠祝竹猪煮逐诸朱铸嘱驻烛拄',
  zhua: '抓爪',
  zhuai: '拽',
  zhuan: '转专传砖赚撰篆',
  zhuang: '装状壮撞庄桩妆',
  zhui: '追坠缀锥椎赘',
  zhun: '准谆',
  zhuo: '桌捉着卓琢拙酌灼浊',
  zi: '字自子资紫仔姿滋籽咨姊孜',
  zong: '总宗纵棕踪综粽',
  zou: '走奏揍邹',
  zu: '组族足祖阻租卒诅',
  zuan: '钻纂',
  zui: '最嘴罪醉',
  zun: '尊遵樽',
  zuo: '做作坐左座昨佐凿琢',
};

const VALID_SYLLABLES = new Set(Object.keys(SYLLABLE_DICT));

export interface PinyinCandidate {
  text: string;
  consumedLength: number;
}

/**
 * Segment an unbroken lowercase pinyin string into syllables using longest-match greedy DP.
 */
export function segmentPinyin(input: string): string[] {
  const clean = input.toLowerCase().replace(/[^a-z]/g, '');
  const result: string[] = [];
  let i = 0;
  while (i < clean.length) {
    let matched = '';
    const maxLen = Math.min(6, clean.length - i);
    for (let len = maxLen; len >= 1; len -= 1) {
      const sub = clean.slice(i, i + len);
      if (VALID_SYLLABLES.has(sub)) {
        matched = sub;
        break;
      }
    }
    if (matched) {
      result.push(matched);
      i += matched.length;
    } else {
      result.push(clean.slice(i));
      break;
    }
  }
  return result;
}

/**
 * Format raw pinyin buffer with syllable separators (e.g. "nihao" -> "ni'hao").
 */
export function formatPinyinDisplay(raw: string): string {
  const clean = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return '';
  return segmentPinyin(clean).join("'");
}

/**
 * Resolve ranked Chinese candidates for a pinyin buffer.
 */
export function lookupPinyinCandidates(raw: string, limit = 16): PinyinCandidate[] {
  const clean = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return [];

  const seen = new Set<string>();
  const out: PinyinCandidate[] = [];

  const pushUnique = (text: string, consumedLength: number) => {
    if (!text || seen.has(text) || out.length >= limit) return;
    seen.add(text);
    out.push({ text, consumedLength });
  };

  // 1. Exact phrase match
  const exactPhrases = PHRASE_DICT[clean];
  if (exactPhrases) {
    for (let i = 0; i < exactPhrases.length; i += 1) {
      pushUnique(exactPhrases[i], clean.length);
    }
  }

  // 2. Exact single syllable match (takes priority over longer prefix phrases like "wo" -> "我")
  const exactChars = SYLLABLE_DICT[clean];
  if (exactChars) {
    const chars = Array.from(exactChars);
    for (let i = 0; i < chars.length && out.length < limit; i += 1) {
      pushUnique(chars[i], clean.length);
    }
  }

  // 3. Prefix phrase match (great for fast mobile input like "nih" -> "你好")
  if (clean.length >= 2) {
    const phraseKeys = Object.keys(PHRASE_DICT);
    let prefixAdded = 0;
    for (let i = 0; i < phraseKeys.length && prefixAdded < 4 && out.length < limit; i += 1) {
      const k = phraseKeys[i];
      if (k.length > clean.length && k.indexOf(clean) === 0) {
        pushUnique(PHRASE_DICT[k][0], clean.length);
        prefixAdded += 1;
      }
    }
  }

  // 4. Multi-syllable segmentation composition (e.g., "woxihuan" -> "我喜欢", "nihaoma" -> "你好吗")
  const segments = segmentPinyin(clean);
  if (segments.length >= 2) {
    let composed = '';
    let consumed = 0;
    let allMatched = true;
    let segIdx = 0;
    while (segIdx < segments.length) {
      // Check two-syllable phrase first
      if (segIdx + 1 < segments.length) {
        const pair = segments[segIdx] + segments[segIdx + 1];
        if (PHRASE_DICT[pair] && PHRASE_DICT[pair].length > 0) {
          composed += PHRASE_DICT[pair][0];
          consumed += pair.length;
          segIdx += 2;
          continue;
        }
      }
      const syl = segments[segIdx];
      const pool = SYLLABLE_DICT[syl];
      if (pool && pool.length > 0) {
        composed += Array.from(pool)[0];
        consumed += syl.length;
      } else {
        allMatched = false;
        break;
      }
      segIdx += 1;
    }
    if (composed && consumed > 0 && (allMatched || composed.length >= 2)) {
      pushUnique(composed, consumed);
    }

    // Also offer first syllable single characters so user can pick step-by-step
    const firstSyl = segments[0];
    const firstPool = SYLLABLE_DICT[firstSyl];
    if (firstPool) {
      const chars = Array.from(firstPool);
      for (let i = 0; i < Math.min(8, chars.length) && out.length < limit; i += 1) {
        pushUnique(chars[i], firstSyl.length);
      }
    }
  }

  // 5. Prefix single-syllable fallback (e.g. typing "zh" suggests "这", "中", "知", etc.)
  if (out.length < 6) {
    const keys = Object.keys(SYLLABLE_DICT);
    for (let i = 0; i < keys.length && out.length < limit; i += 1) {
      const k = keys[i];
      if (k.indexOf(clean) === 0 && k !== clean) {
        const firstCh = Array.from(SYLLABLE_DICT[k])[0];
        if (firstCh) {
          pushUnique(firstCh, clean.length);
        }
      }
    }
  }

  return out;
}

export const QUICK_CN_PUNCTUATION: string[] = ['，', '。', '！', '？', '、', '“', '”', '…'];
