// Game Night card library. Shared by the offline page (index.html) and the online games.
// Loads as a classic <script> and as a module import; it only sets globalThis.GAME_NIGHT_CARDS.
// To add cards: put a line in the right deck below. Keep it family friendly.
(function () {
const pair = (line) => line.split(' | ');
const rows = (text) => text.trim().split('\n').map(pair);
const splitRows = (text) => text.trim().split('\n').map((line) => line.split(' :: ').map(pair));

const translationPrompts = {
  zh: {
    sayings: [
      '画蛇添足', '对牛弹琴', '守株待兔', '亡羊补牢', '井底之蛙', '掩耳盗铃',
      '狐假虎威', '雪中送炭', '拔苗助长', '一箭双雕', '台上一分钟，台下十年功',
      '路遥知马力，日久见人心',
      "画龙点睛", "刻舟求剑", "叶公好龙", "盲人摸象",
      "指鹿为马", "愚公移山", "如虎添翼", "打草惊蛇",
      "鹤立鸡群", "狼吞虎咽", "鸡飞狗跳", "自相矛盾",
      "纸上谈兵", "骑驴找马", "一口吃不成胖子", "有志者，事竟成",
    ],
    poetry: [
      '床前明月光，疑是地上霜。', '举头望明月，低头思故乡。', '春眠不觉晓，处处闻啼鸟。',
      '谁知盘中餐，粒粒皆辛苦。', '白日依山尽，黄河入海流。', '海内存知己，天涯若比邻。',
      '两个黄鹂鸣翠柳，一行白鹭上青天。', '飞流直下三千尺，疑是银河落九天。',
      "等闲识得东风面，万紫千红总是春。", "不知细叶谁裁出，二月春风似剪刀。", "独在异乡为异客，每逢佳节倍思亲。", "竹外桃花三两枝，春江水暖鸭先知。",
      "野火烧不尽，春风吹又生。", "欲穷千里目，更上一层楼。", "只在此山中，云深不知处。", "儿童相见不相识，笑问客从何处来。",
      "桃花潭水深千尺，不及汪伦送我情。", "春风又绿江南岸，明月何时照我还。", "小荷才露尖尖角，早有蜻蜓立上头。", "举杯邀明月，对影成三人。",
    ],
    titles: [
      '《西游记》', '《三国演义》', '《水浒传》', '《红楼梦》', '《宝莲灯》', '《大闹天宫》',
      '《哪吒之魔童降世》', '《功夫》', '《流浪地球》', '《长安三万里》',
      "《你好，李焕英》", "《长江七号》", "《少林足球》", "《唐人街探案》",
      "《雄狮少年》", "《白蛇：缘起》", "《城南旧事》", "《草房子》",
      "《小兵张嘎》", "《神笔马良》", "《熊出没之夺宝熊兵》", "《大鱼海棠》",
      "《黑猫警长》", "《哪吒闹海》",
    ],
  },
  en: {
    sayings: [
      'Spill the beans', 'Break the ice', 'A fish out of water', 'A piece of cake',
      'On cloud nine', 'Bite off more than you can chew', 'When pigs fly',
      'Better late than never', 'Don’t count your chickens before they hatch',
      'Two heads are better than one', 'Let the cat out of the bag', 'The early bird catches the worm',
      "A needle in a haystack", "Under the weather", "Cry over spilt milk", "Every cloud has a silver lining",
      "Actions speak louder than words", "Practice makes perfect", "The grass is always greener on the other side", "Curiosity killed the cat",
      "Hold your horses", "Put all your eggs in one basket", "A watched pot never boils", "Birds of a feather flock together",
      "Look before you leap", "Rome wasn't built in a day", "The apple doesn't fall far from the tree", "Don't judge a book by its cover",
    ],
    poetry: [
      'Twinkle, twinkle, little star', 'Roses are red, violets are blue',
      'Humpty Dumpty sat on a wall', 'Mary had a little lamb',
      'Jack and Jill went up the hill', 'Hey diddle diddle, the cat and the fiddle',
      'Tyger Tyger, burning bright', 'Shall I compare thee to a summer’s day?',
      "I wandered lonely as a cloud", "How do I love thee? Let me count the ways.", "Once upon a midnight dreary, while I pondered, weak and weary", "Little Miss Muffet sat on a tuffet",
      "Hickory dickory dock, the mouse ran up the clock", "One, two, buckle my shoe", "Ring-a-ring o’ roses, a pocket full of posies", "Star light, star bright, first star I see tonight",
      "Baa, baa, black sheep, have you any wool?", "There was an old woman who lived in a shoe", "Peter Piper picked a peck of pickled peppers.", "Sing a song of sixpence, a pocket full of rye",
    ],
    titles: [
      'Toy Story', 'Finding Nemo', 'Frozen', 'The Lion King', 'Home Alone', 'Kung Fu Panda',
      'Charlie and the Chocolate Factory', 'Alice’s Adventures in Wonderland',
      'The Very Hungry Caterpillar', 'Harry Potter and the Philosopher’s Stone', 'The Wizard of Oz', 'Matilda',
      "How to Train Your Dragon", "Monsters, Inc.", "The Lego Movie", "Ratatouille",
      "The Jungle Book", "Despicable Me", "Beauty and the Beast", "The Incredibles",
      "Diary of a Wimpy Kid", "Where the Wild Things Are", "The Cat in the Hat", "Winnie-the-Pooh",
      "Charlotte’s Web", "Paddington", "Stuart Little", "The Gruffalo",
    ],
  },
};

const bank = {
  actions: rows(`
Learning to ride a unicycle | 学骑独轮车
Getting swarmed by bees | 被一群蜜蜂追
Finding money in your pocket | 在口袋里发现钱
Spilling coffee on your laptop | 把咖啡洒在笔记本电脑上
Getting scolded by a teacher | 被老师批评
Getting dunked on in basketball | 打篮球时被对手扣篮
Hitting a tennis serve out | 打网球时发球出界
Trying to open a stuck jar | 拧不开罐子的盖子
Catching a train just in time | 在最后一刻赶上火车
Stepping on a piece of Lego | 踩到乐高积木
Discovering a spider in your shoe | 发现鞋里有蜘蛛
Walking a dog that refuses to move | 遛一只不肯走的狗
Building a sandcastle | 堆沙堡
Carrying too many shopping bags | 拎着太多购物袋
Trying to take a photo of a moving cat | 想给跑来跑去的猫拍照
Taking a group selfie with a short arm | 胳膊不够长，还想拍集体自拍
Unwrapping a present with oven mitts | 戴着隔热手套拆礼物
Dropping popcorn at the cinema | 在电影院把爆米花洒了
Playing badminton in strong wind | 在大风中打羽毛球
Making dumplings for the first time | 第一次包饺子
Setting off a party popper | 拉响派对礼花
Folding a fitted sheet | 折叠松紧床笠
Stopping an ice cream from melting | 想办法不让冰淇淋融化
Carrying a wobbly birthday cake | 端着摇摇晃晃的生日蛋糕
Getting a kite stuck in a tree | 把风筝卡在树上了
Trying to sneeze during a school photo | 拍校照时突然想打喷嚏
Washing a dog that keeps shaking itself | 给一直抖水的狗洗澡
Fighting with an umbrella that keeps turning inside out | 折腾一把总被风吹翻的伞
Getting on an escalator for the first time | 第一次踏上自动扶梯
Trying to clap with both hands full | 两只手都拿着东西，还想鼓掌
Opening a fizzy bottle that sprays everywhere | 打开汽水瓶时汽水喷得到处都是
Looking for glasses that are on your head | 眼镜就在头顶上，还到处找
Trying to catch falling toast | 伸手去接掉下来的烤面包
Eating noodles that are still too hot | 吃一口烫嘴的面条
Putting together a tent in the rain | 在雨里搭帐篷
Trying to get a mosquito out of the room | 想把一只蚊子赶出房间
Using a hula hoop for the first time | 第一次转呼啦圈
Peeling a boiled egg that won't cooperate | 剥一个怎么也剥不好的水煮蛋
Playing an invisible drum kit | 打一套看不见的架子鼓
Trying to get a coin out of a vending machine | 想把硬币从自动售货机里退出来
Wearing shoes that are far too big | 穿着一双大得离谱的鞋走路
Catching a ball without dropping your ice cream | 一边接球，一边护着冰淇淋
Trying to read a map upside down | 把地图拿反了还在找路
Paddling a canoe in circles | 划独木舟时一直原地打转
Opening a present wrapped in too many layers | 拆一个包了好多层的礼物
Pretending to be asleep when someone walks in | 有人走进来时马上装睡
Trying to blow up a balloon that won't stretch | 吹一个怎么也吹不大的气球
Chasing a runaway shopping trolley | 追一辆自己滑走的购物车
Putting a duvet cover on inside out | 套被套时把里外弄反了
Juggling three oranges for the first time | 第一次试着抛接三个橙子
Trying to take off a jumper that gets stuck | 脱毛衣时脑袋卡住了
Squeezing the last drop out of a toothpaste tube | 挤出牙膏管里最后一点牙膏
Trying to walk quietly in squeaky shoes | 鞋子吱吱响，却想悄悄走过去
A goalkeeper celebrating too early | 守门员高兴得太早了
Practising a speech in front of the mirror | 对着镜子练习演讲
Trying to eat spaghetti with one chopstick | 用一根筷子吃意大利面
Getting sand out of your socks | 把袜子里的沙子抖出来
Shopping while pushing a trolley with a wonky wheel | 推着一边轮子不灵的购物车买东西
Straightening a crooked picture frame | 扶正挂歪的相框
Trying to carry a sleeping cat without waking it | 抱起睡着的猫，又怕把它弄醒`),
  sayings: rows(`
Spill the beans | 泄露秘密
A fish out of water | 像离开水的鱼一样不自在
Break the ice | 打破冷场
A piece of cake | 小菜一碟
On cloud nine | 高兴得飘飘然
Pull someone's leg | 捉弄别人
When pigs fly | 除非猪会飞
Hit the nail on the head | 一针见血
Let the cat out of the bag | 说漏嘴了
Walk on eggshells | 如履薄冰
Under the weather | 身体不舒服
Bite off more than you can chew | 接下了自己应付不了的事
The ball is in your court | 现在轮到你决定了
A needle in a haystack | 大海捞针
Cry over spilt milk | 为已经无法挽回的事后悔
Keep your eyes peeled | 留心观察
Get off on the wrong foot | 一开头就不顺利
Bark up the wrong tree | 找错对象或方向
Put all your eggs in one basket | 把希望全押在一处
Hold your horses | 先等等，别急
Go back to square one | 回到起点重新来过
An elephant in the room | 人人都知道却没人提的事
Rain cats and dogs | 下倾盆大雨
Burn the candle at both ends | 早晚都在忙，把自己累坏
Throw in the towel | 认输放弃
Sit on the fence | 犹豫着不表态
Two peas in a pod | 两个人十分相似
Bury your head in the sand | 对问题视而不见`),
  idioms: rows(`
Draw legs on a snake | 画蛇添足
Play a lute to a cow | 对牛弹琴
A frog at the bottom of a well | 井底之蛙
Mend the pen after losing a sheep | 亡羊补牢
Hide your ears while stealing a bell | 掩耳盗铃
Point to a deer and call it a horse | 指鹿为马
Wait by a stump for a rabbit | 守株待兔
Draw a dragon and dot its eyes | 画龙点睛
A fox borrows the tiger's authority | 狐假虎威
Pull up seedlings to help them grow | 拔苗助长
Catch two birds with one stone | 一举两得
Try to catch the moon in water | 水中捞月
Catch a turtle inside a jar | 瓮中捉鳖
Show off with an axe at a master carpenter’s door | 班门弄斧
Carve a mark on the boat to find a dropped sword | 刻舟求剑
Think of sour plums to soothe your thirst | 望梅止渴
A water buffalo looks at the moon and pants in fear | 吴牛喘月
Add wings to a tiger | 如虎添翼
A dog leaps over a wall when cornered | 狗急跳墙
The sound of a bowstring makes a bird panic | 惊弓之鸟
A fight between a snipe and a clam | 鹬蚌相争
A good horse is discovered by a horse expert | 伯乐相马
A blind man feels one part of an elephant | 盲人摸象
Someone who claims to love dragons hides from a real dragon | 叶公好龙
Throw a stone and ask for directions | 投石问路
A group of people move a mountain | 愚公移山
The one who tied the bell to the tiger must untie it | 解铃还须系铃人
Copy someone else’s frown to try to look beautiful | 东施效颦`),
  films: rows(`
Frozen | 冰雪奇缘
Toy Story | 玩具总动员
Finding Nemo | 海底总动员
The Lion King | 狮子王
Kung Fu Panda | 功夫熊猫
Spirited Away | 千与千寻
Home Alone | 小鬼当家
The Incredibles | 超人总动员
Turning Red | 青春变形记
Mulan | 花木兰
Doraemon | 哆啦A梦
Spider-Man | 蜘蛛侠
Ratatouille | 美食总动员
Up | 飞屋环游记
WALL-E | 机器人总动员
Inside Out | 头脑特工队
Monsters, Inc. | 怪兽电力公司
Moana | 海洋奇缘
Coco | 寻梦环游记
Zootopia | 疯狂动物城
My Neighbour Totoro | 龙猫
The Lego Movie | 乐高大电影
How to Train Your Dragon | 驯龙高手
Despicable Me | 神偷奶爸
Shrek | 怪物史瑞克
The Super Mario Bros. Movie | 超级马力欧兄弟大电影
The Karate Kid | 功夫梦
Charlie and the Chocolate Factory | 查理和巧克力工厂
The Wandering Earth | 流浪地球
Ne Zha | 哪吒之魔童降世
Havoc in Heaven | 大闹天宫
Chang An | 长安三万里`),
  pinyin: rows(`
Panda | 熊猫 | X M
Train | 火车 | H CH
Kite | 风筝 | F ZH
Rabbit | 兔子 | T Z
Sweater | 毛衣 | M Y
Apple | 苹果 | P G
Basketball | 篮球 | L Q
Penguin | 企鹅 | Q E
Mouse | 老鼠 | L SH
Glasses | 眼镜 | Y J
Raincoat | 雨衣 | Y Y
Pillow | 枕头 | ZH T
Kangaroo | 袋鼠 | D SH
Mooncake | 月饼 | Y B
Rocket | 火箭 | H J
Turtle | 乌龟 | W G
Goldfish | 金鱼 | J Y
Lion | 狮子 | SH Z
Cell phone | 手机 | SH J
Grapes | 葡萄 | P T
Banana | 香蕉 | X J
Dumplings | 饺子 | J Z
Watermelon | 西瓜 | X G
Potato | 土豆 | T D
Duck egg | 鸭蛋 | Y D
Pear | 梨子 | L Z
Radish | 萝卜 | L B
Noodles | 面条 | M T
Soup spoon | 汤勺 | T SH
Chopsticks | 筷子 | K Z
Plate | 盘子 | P Z
Cup | 杯子 | B Z
Teapot | 茶壶 | CH H
Umbrella | 雨伞 | Y S
Shoelaces | 鞋带 | X D
Handbag | 皮包 | P B
Scarf | 围巾 | W J
Alarm clock | 闹钟 | N ZH
Photo | 照片 | ZH P
Door lock | 门锁 | M S
Photo album | 相册 | X C
Scissors | 剪刀 | J D
Pencil | 铅笔 | Q B
Eraser | 橡皮 | X P
Mailbox | 信箱 | X X
Balloon | 气球 | Q Q
Toothbrush | 牙刷 | Y SH
Drum | 大鼓 | D G
Flying saucer | 飞碟 | F D
Crab | 螃蟹 | P X
Bathtub | 浴缸 | Y G
Snail | 蜗牛 | W N
Butterfly | 蝴蝶 | H D
Gold medal | 金牌 | J P`),
  scenarios: rows(`
A lion dance opens your school festival | 一场舞狮表演为学校文化周拉开序幕
Someone practises for weeks and nails the performance | 有人苦练了几个星期，演出终于成功
Your team wins on the last point | 你们队靠最后一分赢得比赛
Your family tries to fit ten people into one selfie | 全家十个人挤在一起自拍
The kitchen is a disaster after making dumplings | 包完饺子后，厨房一片狼藉
One clever idea fixes two problems | 一个好主意解决了两个问题
Everyone has a different excuse for being late | 每个人迟到的理由都不一样
The new person quietly outperforms everyone | 刚来的新人不声不响地超过了所有人
An extra decoration ruins the cake | 多加的一个装饰反而毁了蛋糕
A friend arrives just when you need help | 你正需要帮忙时，朋友及时出现
The room goes silent before a big announcement | 宣布大消息之前，房间里鸦雀无声
A long queue forms for the best dessert | 大家排长队等着吃最受欢迎的甜点
Someone keeps adjusting a plan so long that nobody gets to start | 有人一直改计划，改到大家都没法开始
A teammate makes a mistake, then comes back and wins | 队友犯了个错，后来反败为胜
Someone offers to carry all the dishes and drops half of them | 有人想一次拿完所有盘子，结果摔了一半
A brilliant singer surprises people at a tiny neighbourhood show | 一位歌手在社区的小演出中让大家大吃一惊
Two people look totally different but always have the same ideas | 两个人看起来完全不同，想法却总凑到一起
Nobody can find the tickets until someone checks the first place they looked | 大家一直找不到票，最后却在第一个查看的地方找到了
Your family begins a day trip without checking the weather | 全家出发去一日游，谁都没看天气预报
The youngest person is the only one who reads the instructions | 只有年纪最小的人认真读了说明书
A friend keeps you laughing through a two-hour train delay | 火车晚点两小时，朋友一路把你逗得直笑
Two teams disagree but end up solving the puzzle together | 两队意见不同，最后却一起解开了谜题
A hiker finally reaches a lookout and goes quiet at the view | 徒步的人终于走到观景台，看见美景时一句话也说不出来
A team stays calm while everything around them goes wrong | 周围状况不断，这个队却沉着应对
Someone shares credit for a win even though they did most of the work | 有人做了大部分工作，获胜后却把功劳和大家分享
Everybody wants to copy the winner’s technique before learning the basics | 大家还没学会基本功，就想模仿冠军的技巧
A small rumour grows with every retelling | 一个小传闻越传越夸张
A quiet classmate helps everyone finish a group project on time | 一位平时不爱说话的同学帮大家按时完成了小组作业
A rainstorm ruins the picnic but everyone has more fun indoors | 大雨打乱了野餐计划，可大家在屋里反而玩得更开心
One person makes a fuss about a very tiny problem | 有人为一件芝麻小事闹得不可开交
Two friends start a new hobby and encourage each other through setbacks | 两个朋友一起培养新爱好，遇到挫折时互相鼓励
The show keeps improving after each act | 一场演出一幕比一幕精彩`),
  relay: rows(`
With one heart and one mind | 一心一意
A great display of skill | 大显身手
Worth its name | 名不虚传
Whatever you set your mind to works out | 心想事成
A good start makes a fine finish | 善始善终
A promising future | 前程似锦
A lucky wind fills the sails | 一帆风顺
Find joy in helping others | 助人为乐
All kinds of colours | 五颜六色
Completely absorbed | 全神贯注
Share the same view | 不谋而合
A late starter catches up | 后来居上
When the water recedes, the rocks appear | 水落石出
Slap the table in admiration | 拍案叫绝
Every year brings something extra | 年年有余
Connect everything into a whole | 融会贯通
Take such pleasure in it that you never get tired | 乐此不疲
Everything looks new | 焕然一新
Take things one step at a time | 循序渐进
Wait for an opening | 伺机而动
Move like roaming clouds and flowing water | 行云流水
Take the lead | 一马当先
Go smoothly with the current | 顺水推舟
Advance in great strides | 大步流星
Show tenacity and never give up | 坚持不懈`),
  syllables: splitRows(`
Name an animal | 说出一种动物 :: alligator → kangaroo → panda → dog | alligator → 长颈鹿 → 熊猫 → 狗
Name a food | 说出一种食物 :: macaroni → pineapple → mango → rice | macaroni → 火龙果 → 饺子 → 饭
Name a musical instrument | 说出一种乐器 :: harmonica → violin → trumpet → flute | harmonica → 小提琴 → 古筝 → 笛
Name something in a classroom | 说出教室里的一样东西 :: calculator → computer → pencil → desk | calculator → 电脑桌 → 铅笔 → 书
Name something at a picnic | 说出野餐时会看到的一样东西 :: watermelon → lemonade → sandwich → plate | watermelon → 三明治 → 水果 → 碗
Name something in a kitchen | 说出厨房里的一样东西 :: container lid → spatula → kettle → spoon | container lid → 微波炉 → 水壶 → 锅
Name a sport or activity | 说出一项体育运动或活动 :: aerobics class → basketball → tennis → golf | aerobics class → 羽毛球 → 网球 → 跑
Name a place | 说出一个地点 :: Antarctica → Canada → Beijing → Rome | Antarctica → 新加坡 → 北京 → 沪
Name something at the beach | 说出海边能看到的一样东西 :: beach umbrella → jellyfish → sun hat → sand | beach umbrella → 游泳圈 → 沙滩 → 浪
Name an item of clothing | 说出一件衣物 :: pyjama top → cardigan → jacket → sock | pyjama top → 棒球帽 → 毛衣 → 袜
Name a way to get around | 说出一种交通工具 :: helicopter → motorbike → taxi → bus | helicopter → 自行车 → 火车 → 船
Name a kind of weather | 说出一种天气现象 :: torrential rain → hurricane → snowfall → fog | torrential rain → 暴风雪 → 雷雨 → 雾
Name something in a bathroom | 说出卫生间里的一样东西 :: toilet paper → bathroom scale → soap dish → sink | toilet paper → 洗发水 → 毛巾 → 镜
Name something in a garden | 说出花园里会看到的一样东西 :: chrysanthemum → butterfly → daisy → bee | chrysanthemum → 向日葵 → 蚯蚓 → 花
Name something with wheels | 说出一样有轮子的东西 :: shopping trolley → bicycle → wagon → truck | shopping trolley → 救护车 → 卡车 → 车
Name something at a birthday party | 说出生日聚会上会看到的一样东西 :: vanilla cake → party hats → balloon → gift | vanilla cake → 生日帽 → 气球 → 歌
Name something cold | 说出一样凉的东西 :: frozen yoghurt → ice lolly → ice cube → frost | frozen yoghurt → 冰淇淋 → 冰块 → 雪
Name a sound | 说出一种声音 :: microwave beep → doorbell ring → footsteps → clap | microwave beep → 喇叭声 → 雷声 → 嘘
Name something you take camping | 说出一样露营会带的东西 :: portable stove → sleeping bag → flashlight → tent | portable stove → 手电筒 → 帐篷 → 水
Name something with buttons | 说出一样带按钮或扣子的东西 :: remote control → microwave → laptop → phone | remote control → 微波炉 → 外套 → 表`),
  oneWord: rows(`
Name a three-syllable fruit | 说出一种三个字的水果
Name a three-syllable animal | 说出一种三个字的动物
Name a three-syllable thing you can eat | 说出一种三个字的食物
Name a three-syllable place | 说出一个三个字的地名
Name a three-syllable musical instrument | 说出一种三个字的乐器
Name a three-syllable sport | 说出一种三个字的运动
Name a three-syllable drink | 说出一种三个字的饮料
Name a three-syllable kitchen item | 说出一种三个字的厨房用品
Name a three-syllable vehicle | 说出一种三个字的交通工具
Name a three-syllable item of clothing | 说出一种三个字的穿戴用品
Name a three-syllable kind of weather | 说出一种三个字的天气现象
Name a three-syllable thing you could find in a garden | 说出一种在花园里能找到的三个字的东西
Name a three-syllable piece of furniture | 说出一种三个字的家具
Name a three-syllable thing you use at school | 说出一样上学时会用到的三个字的东西
Name a three-syllable fictional character | 说出一个名字有三个字的虚构角色
Name a three-syllable country or city | 说出一个名字有三个字的国家或城市
Name a three-syllable bug | 说出一种名字有三个字的小虫
Name a three-syllable vegetable | 说出一种三个字的蔬菜
Name a three-syllable word for feeling good | 说出一个表达开心的三字词
Name a three-syllable thing you'd see at a hospital | 说出一样在医院能看到的三个字的东西
Name a three-syllable way to relax | 说出一种三个字的放松方式
Name a three-syllable object that can fit in a pocket | 说出一样口袋里装得下的三个字的物品
Name a three-syllable thing that can fly | 说出一样会飞的三个字的人、动物或物品`),
  threeWords: rows(`
Name something you would bring to a party | 说一样你会带去聚会的东西
What would you say to an alien at the door? | 外星人来敲门时，你会说什么？
What's the worst thing to hear just before a flight? | 飞机起飞前，你最不想听到哪句话？
Invent an ice cream flavour | 发明一种冰淇淋口味
Name something you'd tell a talking cat | 你会对一只会说话的猫说什么？
What should a dragon eat for breakfast? | 龙的早餐吃什么好？
Name a very strange birthday present | 说出一件很奇怪的生日礼物
Give your team a dramatic name | 给自己的队伍取一个夸张的名字
Invent a new sport for the Olympics | 给奥运会发明一项新运动
Give a pirate some life advice | 给一名海盗提一个人生建议
Give a fish some advice about school | 给一条要上学的鱼提个建议
Name something you could shout after winning a point | 得分之后，你会喊什么？
Invent a name for a neighbourhood café | 给街坊咖啡馆想个名字
What instruction would you give a robot vacuum? | 你会给扫地机器人下什么指令？
Name something you'd definitely leave out of a sandwich | 说一样你绝对不会夹进三明治的东西
Invent an unusual job for a kangaroo | 给袋鼠发明一种奇怪的工作
What would you say if you found a dragon in your kitchen? | 在厨房发现一条龙，你会说什么？
Name a TV show starring your family | 给一部全家主演的电视节目起名
Describe a very bad hiding spot | 描述一个很差劲的藏身处
Name an excuse for missing the bus | 编一个没赶上公交车的借口
Invent a magic spell for fixing a mess | 发明一个能收拾残局的魔法咒语
Give a name to a newly discovered planet | 给一颗新发现的行星起名
Write a warning for a very messy bedroom | 给特别乱的卧室写句警告
What would a cat write on its business card? | 猫会在名片上写什么？
Name the worst possible topping for porridge | 说出一种最不适合加进燕麦粥的配料
Invent a sound a broken doorbell might make | 发明一种坏门铃可能发出的声音
Name a strange thing to find in the freezer | 说一样在冰箱冷冻室里发现了会觉得奇怪的东西
How would you tell someone the last dumpling is yours? | 你会怎么告诉别人最后一个饺子是你的？
Name a disaster that could happen in a photo booth | 说出一件可能发生在自拍亭里的糗事
Invent a motto for people who keep losing their keys | 给总丢钥匙的人编一句座右铭`),
  contactEn: ['MANGO', 'BASKET', 'CANDLE', 'FOREST', 'BUTTON', 'PENGUIN', 'ROCKET', 'SANDWICH', 'MARKET', 'LANTERN', 'POCKET', 'MONKEY', 'PURPLE', 'GARDEN', 'TEAPOT', 'TREASURE', 'RABBIT', 'BLANKET', 'BANANA', 'BISCUIT', 'BUBBLE', 'CARPET', 'CASTLE', 'CHAIR', 'CRICKET', 'DOLPHIN', 'DRAGON', 'ELEPHANT', 'ENVELOPE', 'FEATHER', 'FIREWORK', 'GIRAFFE', 'GLASSES', 'HONEY', 'ISLAND', 'KITTEN', 'LEMON', 'MARBLE', 'MIRROR', 'NAPKIN', 'OCTOPUS', 'ORANGE', 'PENCIL', 'PICNIC', 'PILLOW', 'POPCORN', 'RAINCOAT', 'SHADOW', 'SPOON', 'TIGER', 'TUNNEL', 'UMBRELLA', 'WINDOW'],
  contactZh: rows(`
Watermelon | 西瓜 | xi gua
Train | 火车 | huo che
Panda | 熊猫 | xiong mao
Apple | 苹果 | ping guo
Mobile phone | 手机 | shou ji
Grapes | 葡萄 | pu tao
Banana | 香蕉 | xiang jiao
Pineapple | 菠萝 | bo luo
Pencil | 铅笔 | qian bi
Umbrella | 雨伞 | yu san
Slippers | 拖鞋 | tuo xie
Teacher | 老师 | lao shi
Basketball | 篮球 | lan qiu
Red envelope | 红包 | hong bao
TV set | 电视机 | dian shi ji
Mooncake | 月饼 | yue bing
Small dog | 小狗 | xiao gou
Bookshop | 书店 | shu dian
Moon | 月亮 | yue liang
Pigeon | 鸽子 | ge zi
Beach | 海滩 | hai tan
Lamp | 台灯 | tai deng
Pine tree | 松树 | song shu
Lion | 狮子 | shi zi
Letter | 信件 | xin jian
Sunglasses | 墨镜 | mo jing
Jam | 果酱 | guo jiang
Soy milk | 豆浆 | dou jiang
Bun | 包子 | bao zi
Shoes | 鞋子 | xie zi
Cartoon | 动画片 | dong hua pian
Teddy bear | 玩具熊 | wan ju xiong
Chocolate | 巧克力 | qiao ke li
Hamburger | 汉堡包 | han bao bao
Elephant | 大象 | da xiang
Owl | 猫头鹰 | mao tou ying
Train station | 火车站 | huo che zhan
Bus | 公交车 | gong jiao che
Library | 图书馆 | tu shu guan
Zoo | 动物园 | dong wu yuan
Spaceship | 飞船 | fei chuan
Balloon | 气球 | qi qiu
Butterfly | 蝴蝶 | hu die
Magnet | 磁铁 | ci tie
Photo | 照片 | zhao pian
Tea leaves | 茶叶 | cha ye`),
  sentences: [
    ['My uncle hid the birthday cake under the kitchen table.', [2, 3, 6, 10], '叔叔/把/生日/蛋糕/藏/在/厨房/桌子/底下。', [1, 4, 5, 8]],
    ['The dog carried my slipper all the way to the garden.', [2, 3, 5, 11], '小狗/把/我/的/拖鞋/叼/到/了/花园。', [1, 5, 6, 9]],
    ['We ordered dumplings after missing the last train home.', [2, 3, 5, 8], '我们/错过/末班/火车/后/点/了/饺子。', [2, 4, 6, 8]],
    ['My cousin found a coin inside a bowl of popcorn.', [2, 3, 5, 10], '表哥/在/一/碗/爆米花/里/找到/了/一/枚/硬币。', [1, 5, 7, 11]],
    ['The neighbours heard someone singing while they washed their car.', [2, 3, 5, 10], '邻居/洗车/时/听见/有人/唱歌。', [1, 2, 4, 6]],
    ['The children drew a tiger on the window with chalk.', [2, 3, 5, 8], '孩子们/用/粉笔/在/窗户/上/画/了/一/只/老虎。', [1, 3, 5, 11]],
    ['My grandma dropped her keys into a bag of oranges.', [2, 3, 5, 10], '奶奶/不小心/让/钥匙/掉/进/了/一/袋/橙子/里。', [1, 4, 5, 10]],
    ['A penguin walked into the shop and asked for slippers.', [2, 3, 6, 10], '一/只/企鹅/走进/商店/来/买/拖鞋。', [3, 4, 5, 8]],
    ['Our team won the match after losing the first set.', [2, 3, 5, 10], '我们/输/了/第一/局/后/赢/了/比赛。', [2, 5, 7, 9]],
    ['Dad put the remote in the fridge by mistake.', [1, 2, 4, 7], '爸爸/不小心/把/遥控器/放进/了/冰箱。', [1, 4, 5, 7]],
    ["The cat knocked a spoon off the shelf during breakfast.", [2, 3, 5, 10], "猫/吃/早饭/的/时候/把/勺子/从/架子/上/碰/掉/了。", [1, 3, 7, 11]],
    ["My sister wrapped a potato and called it a present.", [2, 3, 5, 10], "姐姐/把/一/个/土豆/包/了/起来/说/是/礼物。", [1, 5, 6, 11]],
    ["Our neighbour borrowed a ladder to rescue a kite.", [2, 3, 5, 9], "邻居/借/了/一/架/梯子/去/救/一/只/风筝。", [1, 2, 6, 11]],
    ["A duck followed the children all the way to school.", [2, 3, 5, 10], "一/只/鸭子/跟/着/孩子们/一路/走/到/了/学校。", [3, 4, 6, 11]],
    ["The coach brought a whistle but forgot the match ball.", [2, 3, 5, 10], "教练/带/了/哨子/却/忘/了/比赛/用/的/球。", [1, 2, 4, 11]],
    ["A tram stopped by the park just as it started to rain.", [2, 3, 6, 12], "一/辆/电车/刚/在/公园/旁/停/下/就/开始/下雨/了。", [3, 6, 8, 12]],
    ["The waiter balanced three bowls on one arm.", [2, 3, 5, 8], "服务员/用/一/只/手臂/托/稳/了/三/只/碗。", [1, 5, 6, 11]],
    ["Dad found the recipe inside the book about dinosaurs.", [2, 4, 7, 9], "爸爸/在/一/本/讲/恐龙/的/书/里/找到/了/菜谱。", [6, 8, 10, 12]],
    ["The dog buried a sock beside the fence.", [2, 3, 5, 8], "小狗/在/围栏/旁/埋/了/一/只/袜子。", [1, 3, 5, 9]],
    ["My cousin brought a torch to the cinema by mistake.", [2, 3, 5, 8], "表姐/不小心/带/着/手电筒/去/了/电影院。", [1, 3, 5, 8]],
    ["The kite landed in a puddle near the gate.", [2, 3, 6, 9], "风筝/掉/进/了/大门/旁边/的/水坑。", [1, 2, 5, 8]],
    ["The baby clapped when the pianist stopped playing.", [2, 3, 6, 7], "钢琴家/停/下/来/时/宝宝/拍手/了。", [1, 2, 6, 7]],
    ["I lent my umbrella to a tourist outside the station.", [2, 4, 7, 10], "我/在/车站/外/借/了/一/把/雨伞/给/一/位/游客。", [3, 5, 9, 13]],
    ["The baker put a strawberry on every cupcake.", [2, 3, 5, 8], "面包师/在/每/个/小蛋糕/上/放/了/一/颗/草莓。", [1, 5, 7, 11]],
    ["The cat hid under a chair when the doorbell rang.", [2, 3, 6, 9], "门铃/响/时/猫/躲/到/了/椅子/下面。", [1, 4, 5, 8]],
    ["After practice we ate noodles next to the train station.", [2, 4, 5, 10], "训练/结束/后/我们/在/火车站/旁边/吃/了/面条。", [1, 6, 8, 10]],
    ["A pigeon stole some bread from the picnic basket.", [2, 3, 5, 8], "一/只/鸽子/从/野餐/篮/里/叼/走/了/一/点/面包。", [3, 5, 8, 13]],
    ["Our teacher turned a cardboard box into a theatre.", [2, 3, 6, 9], "老师/把/一/个/纸箱/改造/成/了/一/座/剧院。", [1, 5, 6, 11]],
    ["We missed the bus because we stopped to photograph a rainbow.", [2, 4, 9, 11], "我们/停/下来/拍/彩虹/所以/错过/了/公交车。", [4, 5, 7, 9]],
    ["The shopkeeper drew a star on the receipt.", [2, 3, 5, 8], "店主/在/收据/上/画/了/一/颗/星星。", [1, 3, 5, 9]],
    ["I caught the ball just before it hit the kitchen window.", [2, 4, 10, 11], "球/快/撞到/厨房/的/窗户/时/我/接住/了/它。", [1, 4, 6, 9]],
    ["Three friends shared one umbrella on the way to the market.", [2, 3, 5, 11], "三/个/朋友/共用/一/把/伞/走/去/市场。", [3, 4, 7, 10]],
    ["The child dropped a coin inside a shoe.", [2, 3, 5, 8], "孩子/让/一/枚/硬币/掉/进/了/鞋子/里。", [1, 5, 6, 9]],
    ["Our grandma labelled jars of jam with a green pen.", [2, 3, 6, 10], "奶奶/用/一/支/绿色/的/笔/给/一/罐罐/果酱/贴/上/了/标签。", [1, 7, 11, 15]],
  ],
  recital: rows(`
The detective knocked twice. A voice said, “Come in, but leave the duck outside.” The detective looked down. There had been no duck a second ago. | 侦探敲了两下门。屋里有人说：“请进，不过把鸭子留在外面。”侦探低头一看。刚才明明没有鸭子。
At breakfast I put eight blueberries on my plate. I counted again and there were only six. Across the table, my little brother was suddenly very interested in the ceiling. | 早餐时，我在盘子里放了八颗蓝莓。我再数一次，只剩六颗。桌子对面，弟弟突然很认真地盯着天花板。
Our coach said to get a good night's sleep. Unfortunately, the parrot heard the whole talk and practised the instructions until two in the morning. | 教练叫我们晚上好好睡觉。没想到，鹦鹉把整段话都听了进去，一直练到凌晨两点。
The person in front of me bought one lemon and a birthday card. When the cashier asked about a gift bag, they replied, “It's for the lemon.” | 排在我前面的人买了一个柠檬和一张生日贺卡。收银员问要不要礼品袋，那人回答：“给柠檬用的。”
Welcome to my cooking show. Today we are making toast. The first step is finding the toaster. If anyone sees it, please tell my grandfather. | 欢迎来到我的美食节目。今天我们做烤面包。第一步是找到烤面包机。如果有人看见了，请告诉我爷爷。
The elevator opened and a man stepped out carrying a goldfish. “Wrong floor,” he said. The fish looked as if it had known all along. | 电梯门开了，一位男士捧着一条金鱼走出来。“走错楼层了，”他说。那条金鱼看起来早就知道了。
I left my umbrella on the train. A week later I saw it again, perfectly dry, sitting on a bench with a note that said it needed a holiday. | 我把雨伞落在了火车上。一个星期后，我又见到了它。它干干的，放在长椅上，旁边有张纸条写着：我想放个假。
The rabbit won the talent show without doing anything. Everyone else had spent weeks practising. The judges said they admired its confidence. | 兔子什么都没做，就赢了才艺比赛。其他选手练习了好几个星期。评委说，他们最欣赏兔子的自信。
I bought a notebook to record my dreams. On the first page I wrote, “Buy a better pillow.” On the second page I wrote, “Stop dreaming about stationery.” | 我买了一本笔记本来记录梦境。第一页写着：“买个更好的枕头。”第二页写着：“别再梦到文具了。”
We agreed to meet beside the big tree. The park had forty big trees. Luckily, Auntie was the only person standing under one holding a pineapple. | 我们约好在大树旁边见面。公园里却有四十棵大树。幸好，只有阿姨站在树下，手里还拿着一个菠萝。
In the middle of my science presentation, the classroom clock fell off the wall. I called it a demonstration of gravity. The teacher gave me an extra point. | 科学演讲讲到一半，教室的钟从墙上掉了下来。我说这是重力演示。老师还给我加了一分。
The museum ticket said no flash photography. I turned the flash off. That's when the person beside me turned on a torch and said, “How about this?” | 博物馆的门票上写着拍照不能用闪光灯。我把闪光灯关了。旁边的人却打开手电筒问：“这样呢？”
My grandmother has a folder labelled “Useful recipes”. It contains exactly one recipe and twenty-three photos of the dog looking disappointed. | 奶奶有个叫“实用菜谱”的文件夹，里面只有一份菜谱，还有二十三张我们家狗一脸失望的照片。
During a very serious meeting, a ladybug landed on the microphone. We all waited while the chairperson asked whether it had any announcements. | 开会开得正严肃，一只瓢虫落在麦克风上。主持人问它有什么事要宣布，大家都等着听。
The delivery driver left our package at number seventeen. We live at seventy-one. By the time we swapped parcels, both houses had brewed a pot of tea. | 快递员把包裹送到了十七号。我们住七十一号。等两家把包裹换回来时，双方都已经泡好了一壶茶。
I borrowed an umbrella before the race. I forgot to shut it before the starting whistle. For the first twenty metres, everyone thought I was a referee. | 赛跑前我借了一把伞，出发哨响时我忘了收伞。跑了二十米，大家还以为我是裁判。
Notice to all passengers. The train is running three minutes late because a duck has boarded and refuses to say where it is going. | 各位乘客请注意。本次列车晚点三分钟，因为一只鸭子上了车，却怎么也不肯说要去哪儿。
The note on the fridge said, “Do not touch my pudding.” I didn't touch it. I used a spoon, which seemed like a fair compromise. | 冰箱上的纸条写着：“别碰我的布丁。”我确实没用手碰，只用了勺子。我觉得这样挺公平的。
On the first day of camp, we were told to bring something waterproof. Ben brought a goldfish. Nobody could explain why that technically didn't count. | 露营第一天，老师说请带一样防水的东西。本带来了一条金鱼。大家一时也说不清它为什么不算。
I ordered a small bowl of noodles. The waiter brought a bowl big enough to bathe a baby. He said the large bowl needed two waiters. | 我点了一小碗面。服务员端来的碗大得能给小宝宝洗澡。他说大碗得两个人抬。
When the coach asked why I was late, I said a goose blocked the gate. She believed me immediately and asked whether it was the same goose as yesterday. | 教练问我为什么迟到，我说有只鹅堵住了大门。她立刻信了，还问是不是昨天那只。
Welcome to the world's quietest concert. The pianist is still asleep, the drummer forgot the sticks, and the singer has asked the audience to do the chorus. | 欢迎来到世界上最安静的音乐会。钢琴家还没睡醒，鼓手忘了带鼓槌，歌手请观众帮忙唱副歌。
For my birthday I asked for a surprise. My family gave me an empty box. When I looked up, they were already eating the cake. | 我过生日时说想要个惊喜。家人递给我一个空盒子。我抬头一看，他们已经在吃蛋糕了。
Please return the blue water bottle to lost property. The green bottle is mine. The red one is full of soup, so please keep it upright. | 请把蓝色水壶交到失物招领处。绿色那个是我的。红色那个装满了汤，请一直竖着拿。
I asked my dog to fetch the newspaper. He came back with a shoe and a tennis ball. I guess he wanted me to read the sports section. | 我让狗去把报纸叼回来。它叼来一只鞋和一个网球。我猜它想让我看看体育版。
The shopkeeper asked if our ice cream was for here or to go. I said, “For the tram.” By the next stop we were wearing most of it. | 店员问我们在店里吃还是打包。我说：“上电车吃。”才到下一站，冰淇淋就有大半蹭在我们身上了。
At the school fair I won a plant. I named it Kevin. The next morning there was a note that said, “Kevin wants a bigger pot.” | 我在学校义卖会上赢了一盆植物，给它起名叫凯文。第二天早上，旁边多了一张纸条：“凯文想换个大一点的花盆。”
The lights went out just before the magician's final trick. When they came back on, the magician was gone and our neighbour was holding the hat. | 魔术师要表演最后一个节目时，灯突然灭了。灯再亮起来，魔术师不见了，只剩邻居拿着那顶帽子。`),
  sfx: rows(`
Snowstorm | 暴风雪
Kettle boiling | 水壶烧开
Crackling campfire | 篝火噼啪响
Old door creaking | 旧门嘎吱响
Balloon losing air | 气球漏气
Slurping noodles | 吸面条
Train leaving a station | 火车驶出车站
Thunderstorm | 雷雨
Phone vibrating | 手机震动
Microwave finishing | 微波炉加热结束
Popcorn popping | 爆米花爆开
Toilet flushing | 马桶冲水
Rocket taking off | 火箭发射
Sneaky footsteps | 蹑手蹑脚的脚步声
Pouring a fizzy drink | 倒汽水
Passing motorbike | 摩托车驶过
A zip on a backpack | 拉书包拉链
A dog drinking from a bowl | 狗从碗里喝水
A spinning fan slowing down | 电风扇慢慢停下来
A fly buzzing near your ear | 苍蝇在耳边嗡嗡叫
A hand pump inflating a bicycle tyre | 用打气筒给自行车轮胎充气
A lawnmower refusing to start | 割草机怎么也启动不了
A camera taking a burst of photos | 相机一连拍了好几张照片
A roll of tape being pulled apart | 抽出一截透明胶带
A washing machine on its spin cycle | 洗衣机甩干时快速旋转
A skateboard rolling across cracks | 滑板滑过一道道缝
A table-tennis rally | 两个人来回打乒乓球
A basketball bouncing to a stop | 篮球弹着弹着停了下来
A cat purring | 猫呼噜呼噜地叫
A book falling shut | 一本书啪的一声合上
Someone biting into a crisp carrot | 有人咬了一口脆胡萝卜
A magic wand going wrong | 魔杖施法时出错了
A robot running out of battery | 机器人快没电了
A car horn in a traffic jam | 堵车时响起的汽车喇叭
Footsteps through wet mud | 踩过湿泥巴的脚步声
An egg sizzling in a frying pan | 鸡蛋在平底锅里滋滋响
A snack packet being opened slowly | 慢慢撕开一包零食
A clock striking midnight | 时钟敲响午夜十二点`),
  songsEn: rows(`
Twinkle, Twinkle, Little Star | 一闪一闪小星星
Happy Birthday to You | 祝你生日快乐
Jingle Bells | 铃儿响叮当
Dancing Queen | Dancing Queen
Let It Go | 随它吧
We Will Rock You | We Will Rock You
The Wheels on the Bus | 巴士上的轮子
Row, Row, Row Your Boat | 划呀划小船
Count on Me | Count on Me
A Whole New World | 崭新的世界
Yellow Submarine | 黄色潜水艇
You've Got a Friend in Me | 你是我的好朋友
Can't Help Falling in Love | Can't Help Falling in Love
Baby Shark | 鲨鱼宝宝
My Bonnie Lies Over the Ocean | My Bonnie Lies Over the Ocean
Do-Re-Mi | 哆来咪
If You're Happy and You Know It | 如果感到幸福你就拍拍手
Old MacDonald Had a Farm | 老麦克唐纳有个农场
Head, Shoulders, Knees and Toes | 头、肩膀、膝盖和脚趾
Baa, Baa, Black Sheep | 咩咩黑绵羊
London Bridge Is Falling Down | 伦敦桥要倒了
Auld Lang Syne | 友谊地久天长
Waltzing Matilda | 丛林流浪汉
Take Me Home, Country Roads | 乡村路带我回家
You Are My Sunshine | 你是我的阳光
Here Comes the Sun | Here Comes the Sun
Hey Jude | Hey Jude
All Star | All Star
Walking on Sunshine | Walking on Sunshine
I'm a Believer | I'm a Believer
We Are the Champions | We Are the Champions
Never Gonna Give You Up | Never Gonna Give You Up
Firework | Firework
Roar | Roar
Shake It Off | Shake It Off
Happy | Happy
Hakuna Matata | 哈库那玛塔塔
Under the Sea | 在海底
How Far I'll Go | How Far I'll Go
You've Got a Friend | You've Got a Friend
Stand by Me | Stand by Me
Lean on Me | Lean on Me
A Spoonful of Sugar | A Spoonful of Sugar
My Favorite Things | My Favorite Things`),
  songsZh: rows(`
The Moon Represents My Heart | 月亮代表我的心
Two Tigers | 两只老虎
Little Star | 小星星
Jasmine Flower | 茉莉花
Sweet as Honey | 甜蜜蜜
Grandma's Penghu Bay | 外婆的澎湖湾
Best Wishes | 恭喜恭喜
Friends | 朋友
Childhood | 童年
The Lonely Warrior | 孤勇者
Rice and Mice | 老鼠爱大米
The Light Chaser | 追光者
Ocean Stars | 星辰大海
The Girl Across the Way | 对面的女孩看过来
Fairy Tale | 童话
Listen to Mum | 听妈妈的话
Little Swallow | 小燕子
Mum Is the Best | 世上只有妈妈好
Pull the Radish | 拔萝卜
The Girl Who Picks Mushrooms | 采蘑菇的小姑娘
Song and Smile | 歌声与微笑
Let's Pull Together on the Oars | 让我们荡起双桨
The Schoolboy | 读书郎
Happy New Year | 新年好
Counting Ducks | 数鸭子
Find a Friend | 找朋友
Little Donkey | 小毛驴
Where Is Spring? | 春天在哪里
Going to School | 上学歌
The Paperboy | 卖报歌
Wishing Us a Long Life | 但愿人长久
The Story of Time | 光阴的故事
Olive Tree | 橄榄树
The Blue and White Porcelain | 青花瓷
A Thousand Miles Away | 千里之外
Sunny Day | 晴天
A Little Happiness | 小幸运
The Brightest Star in the Night Sky | 夜空中最亮的星
The Ordinary Road | 平凡之路
Love You | 爱你
My Future Is Not a Dream | 我的未来不是梦
Snail | 蜗牛`),
  scenes: rows(`
A customer wants to return a pet dragon | 一位顾客想退掉刚买的宠物龙
Two neighbours argue over whose cat is at the door | 两个邻居争论门口的猫到底是谁的
A shoe shop has run out of left shoes | 一家鞋店的左脚鞋全部卖光了
A lost tourist asks a penguin for directions | 一位迷路的游客向企鹅问路
A student negotiates extra time for lunch | 一位学生想争取更长的午休时间
Two detectives interview each other | 两位侦探互相盘问
A flight attendant discovers a duck on board | 一位空乘发现飞机上有一只鸭子
Two cousins both claim the last dumpling | 两个表亲都想吃最后一个饺子
A television reporter interviews a shy robot | 一位电视记者采访一个害羞的机器人
A customer tries to order an invisible cake | 一位顾客想点一个隐形蛋糕
A waiter tells a dragon that the restaurant has run out of spicy food | 服务员告诉一条龙，店里已经没有辣菜了
A passenger tries to get a giant teddy bear onto a crowded tram | 一位乘客想把一只大玩具熊带上拥挤的电车
A barber tries to give a lion a haircut | 理发师想给一头狮子剪头发
A librarian catches a parrot reading aloud | 图书管理员发现一只鹦鹉在大声念书
A coach has to explain badminton to someone from Mars | 教练要给火星人讲解羽毛球
A magician asks a shopkeeper to replace a rabbit that won't disappear | 魔术师想换一只怎么也变不走的兔子
A doctor interviews someone with a laugh that sounds like a doorbell | 医生问诊，病人的笑声像门铃
One cousin lends the other a jumper that is five sizes too big | 一个表亲借了件大五码的毛衣给另一个
A real estate agent shows someone around a house made of biscuits | 房产中介带客人参观一座用饼干做的房子
A chef hires a penguin to run the ice cream counter | 厨师请企鹅来管冰淇淋柜台
A museum guide explains why an exhibit keeps moving | 博物馆讲解员解释为什么一件展品总在动
Two people both insist they have booked the same window seat | 两个人都说自己订了同一个靠窗座位
A parent tries to convince a child that broccoli is a dessert | 家长试图说服孩子西兰花是甜点
An astronaut complains that their shoes keep floating away | 宇航员抱怨鞋子老是飘走
A zookeeper interviews an applicant who speaks only in meows | 动物园管理员面试一位只会喵喵叫的求职者
A detective asks a waiter what happened to the missing plate of chips | 侦探问服务员那盘失踪的薯条去哪了
A director wants the lead actor to pretend it is snowing at the beach | 导演要主角假装海滩正在下雪
Two neighbours try to divide a cake with only a spoon | 两个邻居只有一把勺子，却想平分蛋糕
A cashier rings up a shopping trolley full of identical socks | 收银员给一整车一模一样的袜子结账
A bus driver explains why the bus is going backwards | 公交司机解释为什么车在倒着开`),
  traps: rows(`
Say a number | 说出一个数字
Ask a question | 问一个问题
Use the other player's name | 叫对方的名字
Nod your head | 点头
Point at something | 用手指东西
Touch your own face | 摸自己的脸
Cross your arms | 双手交叉抱在胸前
Say yes or no, or an equivalent | 说“是”或“不是”，或用类似的回答
Repeat the same word twice in a row | 连续说两次同一个词
Give a compliment | 夸奖对方
Say please or its equivalent | 说“请”或用类似的说法
Describe a colour | 描述一种颜色
Make a sound effect | 模仿一个音效
Mention a food | 提到一种食物
Make a promise | 作出承诺
Say thank you or its equivalent | 说“谢谢”或用类似的说法
Say a day of the week | 说出星期几
Mention an animal | 提到一种动物
Describe what you are wearing | 描述自己穿的衣服
Make a sound with a deliberate clap | 故意拍手发出声音
Put both hands on the table at once | 同时把两只手放在桌上
Use a word that you just heard the other player say | 使用对方刚说过的一个词
Give someone instructions | 给别人下指令
Say “I don't know” or its equivalent | 说“我不知道”或意思相同的话
Speak directly to the audience | 直接对观众说话
Mention the weather | 提到天气
Move one object on the table | 移动桌上的一样东西
Say goodbye or its equivalent | 说“再见”或意思相同的话
Whisper a word on purpose | 故意小声说一个词
Start a sentence with “but” or an equivalent | 用“但是”或意思相同的词开头
Quote what somebody else said | 引用别人说过的话`),
  objects: rows(`
A colander | 漏勺
A pair of slippers | 一双拖鞋
A banana | 一根香蕉
A lunchbox | 一个饭盒
A flashlight | 一个手电筒
A clothes peg | 一个晾衣夹
A pair of oven mitts | 一副隔热手套
An alarm clock | 一个闹钟
A rolled-up newspaper | 一卷报纸
A reusable shopping bag | 一个环保购物袋
A hairbrush | 一把梳子
A bath towel | 一条浴巾
A whisk | 一个打蛋器
A rubber duck | 一只橡皮鸭
A bicycle bell | 一个自行车铃
A shower cap | 一顶浴帽
A packet of sticky notes | 一包便利贴
A sieve | 一个筛子
A measuring tape | 一把卷尺
A watering can | 一个洒水壶
A paint roller | 一个油漆滚筒
A wooden spoon | 一把木勺
A fridge magnet | 一块冰箱贴
A roll of bubble wrap | 一卷气泡膜
A giant peg | 一个大夹子
A dustpan | 一个簸箕
A water bottle with a straw | 一个带吸管的水壶
A shower curtain | 一块浴帘
A pizza cutter | 一个披萨滚刀
A pair of swimming goggles | 一副泳镜
A traffic cone | 一个交通锥
A hand fan | 一把扇子
A measuring cup | 一个量杯
A bookmark | 一张书签
A sock with a hole in it | 一只有洞的袜子`),
  buyers: rows(`
A mermaid who hates getting wet | 一条讨厌弄湿自己的人鱼
A penguin with cold feet | 一只脚很冷的企鹅
Someone convinced everything is a phone | 一个觉得任何东西都是手机的人
A pirate scared of the dark | 一个怕黑的海盗
A dragon who keeps burning its lunch | 一条总把午饭烧焦的龙
A time traveller who's always late | 一个总迟到的时空旅行者
A robot learning to cook | 一个正在学习做饭的机器人
A giant who lives in a tiny house | 一个住在小房子里的巨人
A wizard who forgets every spell | 一个记不住咒语的巫师
A cat who hates naps | 一只讨厌睡午觉的猫
An astronaut who misses the beach | 一个想念海滩的宇航员
A teacher whose class is full of dinosaurs | 一个给一群恐龙上课的老师
A chicken who wants to learn to fly | 一只想学飞的鸡
A fish opening a restaurant | 一条准备开餐厅的鱼
A lobster who wants to give better hugs | 一只想学会好好拥抱别人的龙虾
A giraffe whose bedroom ceiling is too low | 一只觉得卧室天花板太低的长颈鹿
A vampire who wants to enjoy beach days | 一个想去海滩玩的吸血鬼
A snail preparing for a race | 一只准备参加赛跑的蜗牛
A koala who keeps missing breakfast | 一只总是错过早餐的考拉
A bear who needs luggage for hibernation | 一头想带行李去冬眠的熊
A fish who wants to become a weather presenter | 一条想当气象主持人的鱼
A penguin trying to host a tropical party | 一只想办热带派对的企鹅
A dinosaur with very short arms | 一只手臂很短的恐龙
A witch who gets carsick on her broom | 一个坐扫帚时会晕车的女巫
A turtle who wants to travel light | 一只想轻装旅行的乌龟
An owl searching for daytime hobbies | 一只想找白天爱好的猫头鹰
A genie who keeps granting wishes by mistake | 一个老是不小心实现别人愿望的精灵
A vampire with a garlic bread business | 一个专卖蒜香面包的吸血鬼
A chef who is tired of washing dishes | 一个不想再洗碗的厨师
A librarian opening a noisy café | 一个想开一家热闹咖啡店的图书管理员
A frog who wants to learn indoor sports | 一只想学室内运动的青蛙
An octopus with eight left gloves | 一只只有八只左手手套的章鱼
A superhero who always loses their cape | 一个总弄丢披风的超级英雄
A cloud that wants to stop raining indoors | 一朵不想再在屋里下雨的云`),
  match: rows(`
Name a number from 1 to 10 | 说出一个 1 到 10 的数字
Name a cardinal direction | 说出东南西北中的一个方向
Name a colour | 说出一种颜色
Name an ice cream flavour | 说出一种冰淇淋口味
Name a household appliance | 说出一种家用电器
Name a movie genre | 说出一种电影类型
Name someone in this room | 说出在场的一位亲友
Name a mammal | 说出一种哺乳动物
Name a fruit you can peel | 说出一种可以剥皮的水果
Name a school subject | 说出一门学校科目
Name a pizza topping | 说出一种披萨配料
Name something red at a family party | 说出聚会上可能出现的红色物品
Name a sport you could play inside | 说出一项可以在室内进行的运动
Name a breakfast food | 说出一种早餐食物
Name a coin denomination in Australia | 说出一种澳大利亚硬币的面值
Name a fruit with a stone | 说出一种有硬果核的水果
Name a breakfast drink | 说出一种早餐时喝的饮料
Name one of the primary colours used in painting | 说出绘画常用的三原色之一
Name a day of the week | 说出星期几
Name a subject you need a calculator for | 说出一门可能用到计算器的科目
Name a place to go on a hot day | 说出一个大热天可以去的地方
Name something you'd find in a pencil case | 说出铅笔盒里的一样东西
Name a number on a clock face | 说出钟面上的一个数字
Name a ball sport | 说出一项球类运动
Name an animal that hops | 说出一种会跳着走的动物
Name a type of noodle | 说出一种面条
Name a board game | 说出一种桌游
Name a flavour of potato chips | 说出一种薯片口味
Name a thing you can fold | 说出一样能折起来的东西
Name a birthday-party decoration | 说出一样生日派对装饰
Name a kind of shoe | 说出一种鞋子
Name a red fruit | 说出一种红色水果
Name a word people use when they answer the phone | 说出大家接电话时常说的一个词
Name a place you might see a queue | 说出一个可能需要排队的地方`),
  personal: rows(`
What are your top three dream travel destinations? | 你最想去旅游的三个地方是哪里？
What are your top three ice cream flavours? | 你最喜欢的三种冰淇淋口味是什么？
What are three compliments you love receiving? | 你最喜欢听到哪三种夸奖？
What are the three worst chores? | 你最不喜欢做的三项家务是什么？
What are three jobs you'd love to try? | 你最想尝试哪三种职业？
What are your three favourite foods? | 你最喜欢的三种食物是什么？
What three films would you happily watch again? | 哪三部电影你愿意再看一遍？
What three childhood games did you enjoy most? | 你小时候最喜欢玩哪三个游戏？
What are three subjects you know a lot about? | 你对哪三个科目或主题最了解？
What three things are you most likely to do on a free afternoon? | 下午有空时，你最可能做哪三件事？
What three things would you take on a road trip? | 开车旅行时，你会带哪三样东西？
What three skills would you love to wake up with? | 如果睡一觉就能学会三项技能，你会选什么？
Which three snacks would you pick for a movie night? | 看电影时你最想吃哪三种零食？
What three animals would you most like to see up close? | 你最想近距离看哪三种动物？
Which three apps do you open most often? | 你最常打开哪三个应用？
Which three smells make you think of home? | 哪三种气味最让你想起家？
If you had a little garden, what three things would you grow? | 如果你有个小花园，你最想种哪三样东西？
What three things would you buy first with a $50 gift card? | 如果收到一张 50 澳元的礼品卡，你最先会买哪三样东西？
What are your three favourite rainy-day activities? | 下雨天你最喜欢做哪三件事？
Which three desserts would you put on a party menu? | 聚会菜单上你会放哪三种甜点？
What three sounds annoy you the fastest? | 哪三种声音最容易让你觉得烦？
What would be your three dream rooms in a house? | 如果能设计自己的家，哪三种房间你最想要？
Which three objects do you lose around the house most often? | 在家里你最常找不到哪三样东西？
What three words would you choose to describe your weekends? | 你会用哪三个词来描述自己的周末？
Which three fictional characters would you invite to dinner? | 你会邀请哪三个虚构角色来吃晚饭？
What three things would you grab for a picnic? | 去野餐时你最想带哪三样东西？
Which three school or childhood memories always make you laugh? | 哪三件上学时或小时候的事，总能把你逗笑？
Which three family dishes would you order again and again? | 哪三道家常菜你怎么吃都吃不腻？
What three small things instantly make your day better? | 哪三件小事会立刻让你心情变好？
If you could redesign your bedroom, what three features would you add? | 如果能重新设计卧室，你会加上哪三样东西？
Which three instruments would you most like to play? | 你最想会演奏哪三种乐器？
What three things would you put in a time capsule? | 如果要做一个时间胶囊，你会放进哪三样东西？`),
  choices: splitRows(`
What's your favourite season? | 你最喜欢哪个季节？ :: Spring | 春天 :: Summer | 夏天 :: Autumn | 秋天 :: Winter | 冬天
Which fruit would you pick? | 你会选哪种水果？ :: Apple | 苹果 :: Banana | 香蕉 :: Mango | 芒果 :: Watermelon | 西瓜
What would you put on your pizza? | 你最想在披萨上加什么？ :: Cheese | 芝士 :: Pepperoni | 意式辣香肠 :: Pineapple | 菠萝 :: Veggies | 蔬菜
What kind of movie would you pick? | 你会选哪种电影？ :: Action | 动作片 :: Comedy | 喜剧片 :: Horror | 恐怖片 :: Romance | 爱情片
How would you relax first? | 你会先选哪种方式放松？ :: Play sport | 做运动 :: Draw | 画画 :: Watch TV | 看电视 :: Play games | 玩游戏
Which drink would you order? | 你会点哪种饮料？ :: Tea | 茶 :: Hot chocolate | 热巧克力 :: Iced coffee | 冰咖啡 :: Lemonade | 柠檬汽水
Which pet would you choose? | 你会选哪种宠物？ :: Dog | 狗 :: Cat | 猫 :: Hamster | 仓鼠 :: Fish | 鱼
Which superpower would you want? | 你最想拥有哪种超能力？ :: Flight | 飞行 :: Invisibility | 隐身 :: Super strength | 超强力量 :: Telepathy | 读心术
Which holiday would you pick? | 你会选哪种度假方式？ :: Beach | 海边 :: Big city | 大城市 :: Mountains | 山里 :: Road trip | 自驾旅行
What's your worst bad-dream scenario? | 哪种情景最像你的噩梦？ :: Forgetting your lines | 忘词 :: Missing a flight | 错过飞机 :: Losing the deciding point | 输掉决胜分 :: Turning up in pyjamas | 穿着睡衣出门
What's your ideal morning? | 你理想中的早晨是什么样的？ :: Sleep in | 睡懒觉 :: Go for a walk | 散步 :: Cook a big breakfast | 做顿丰盛的早餐 :: Go out for a drink | 出去喝杯饮料
Which job would you choose on a trip? | 一家人出去玩，你想负责哪项工作？ :: Pick the route | 规划路线 :: Choose the food | 挑吃的 :: Take the photos | 拍照 :: Choose the music | 选音乐
Which one would you save for last on your plate? | 盘里的哪一样你会留到最后吃？ :: Crispy chips | 香脆薯条 :: Dumpling | 饺子 :: Grilled chicken | 烤鸡肉 :: Fresh fruit | 新鲜水果
What would you eat on a rainy evening? | 下雨的晚上你最想吃什么？ :: Hotpot | 火锅 :: Noodle soup | 汤面 :: Pizza | 披萨 :: Toasted sandwich | 烤三明治
How would you spend a surprise free hour? | 突然多出来一小时，你会做什么？ :: Nap | 睡一会儿 :: Read | 看书 :: Call a friend | 给朋友打电话 :: Go for a walk | 出去散步
Which thing would you hate to leave behind on a trip? | 出门旅行时，你最不想忘带什么？ :: Charger | 充电器 :: Headphones | 耳机 :: Favourite jumper | 最喜欢的毛衣 :: Snacks | 零食
What would you buy at a night market first? | 逛夜市时，你会先买什么？ :: Skewers | 烤串 :: Bubble tea | 珍珠奶茶 :: Jewellery | 饰品 :: A small toy | 小玩具
Which job would you pick in a mystery? | 在推理故事里，你最想当什么角色？ :: Detective | 侦探 :: Witness | 目击者 :: Secret mastermind | 幕后主谋 :: Reporter | 记者
What background noise best helps you focus? | 哪种背景声音最能让你集中注意力？ :: Quiet | 安静无声 :: Rain | 雨声 :: Instrumental music | 纯音乐 :: Café chatter | 咖啡馆的聊天声
Which birthday gift would make your day? | 哪份生日礼物最能让你开心？ :: A handwritten card | 一张手写卡片 :: A homemade cake | 自制蛋糕 :: A surprise outing | 一次惊喜出游 :: A book or game | 一本书或一款游戏
Which skill would you learn in a one-day class? | 如果只有一天上课，你会选学什么？ :: Pottery | 做陶艺 :: Cake decorating | 装饰蛋糕 :: Photography | 摄影 :: Dancing | 跳舞
Which new room would you add to your home? | 如果能给家里加一个房间，你会选什么？ :: Cinema | 家庭影院 :: Games room | 游戏室 :: Sunroom | 阳光房 :: Home gym | 健身房
Which animal would you be for a day? | 如果能当一天动物，你会选哪一种？ :: Eagle | 鹰 :: Dolphin | 海豚 :: Cat | 猫 :: Panda | 熊猫
Where would you sit on a family road trip? | 一家人开车出去玩，你想坐哪里？ :: Drive | 开车 :: Front passenger | 副驾驶座 :: Back window | 后排靠窗 :: Back middle | 后排中间
What's your go-to family game type? | 家庭聚会时你最爱玩哪一类游戏？ :: Acting | 表演类 :: Trivia | 问答类 :: Bluffing | 虚实猜测 :: Word games | 文字类
Which would you order first at yum cha? | 去饮茶时，你会先点哪一样？ :: Har gow | 虾饺 :: Siu mai | 烧卖 :: Custard buns | 奶黄包 :: Egg tarts | 蛋挞
What's the better souvenir? | 你最想买哪种纪念品？ :: Fridge magnet | 冰箱贴 :: Food | 当地特产小吃 :: Postcard | 明信片 :: A shirt | 一件衣服
Which small adventure would you pick this weekend? | 这周末你会选哪一种小冒险？ :: Explore a market | 逛一个没去过的市集 :: Try a new sport | 试一项新运动 :: Take a mystery tram ride | 随便坐一趟电车去看看 :: Cook a new dish | 做一道新菜`),
  heads: rows(`
The Monkey King | 孙悟空
Paddington | 帕丁顿熊
Elsa | 艾莎
A giant panda | 大熊猫
Doraemon | 哆啦A梦
Spider-Man | 蜘蛛侠
Po the Kung Fu Panda | 功夫熊猫阿宝
Santa Claus | 圣诞老人
A penguin | 企鹅
Mulan | 花木兰
Mario | 马力欧
A koala | 考拉
Harry Potter | 哈利·波特
Sherlock Holmes | 福尔摩斯
Winnie-the-Pooh | 小熊维尼
Pikachu | 皮卡丘
The Little Mermaid | 小美人鱼
SpongeBob | 海绵宝宝
A kangaroo | 袋鼠
A dragon | 龙
Totoro | 龙猫
Buzz Lightyear | 巴斯光年
Woody from Toy Story | 《玩具总动员》里的胡迪
Shrek | 史瑞克
Ratatouille's Remy | 《美食总动员》里的小米
Dory from Finding Nemo | 《海底总动员》里的多莉
Olaf from Frozen | 《冰雪奇缘》里的雪宝
Mickey Mouse | 米老鼠
Donald Duck | 唐老鸭
Cinderella | 灰姑娘
Aladdin | 阿拉丁
Snoopy | 史努比
Minion | 小黄人
Batman | 蝙蝠侠
Wonder Woman | 神奇女侠
Ne Zha | 哪吒
Pigsy from Journey to the West | 《西游记》里的猪八戒
The Jade Rabbit | 玉兔
Bruce Lee | 李小龙
Jackie Chan | 成龙
A red fox | 赤狐
A little octopus | 小章鱼
A flamingo | 火烈鸟
A giraffe | 长颈鹿
A crab | 螃蟹
A snowman | 雪人`),
  trivia: splitRows(`
What number is halfway between 20 and 50? | 20 和 50 的正中间是哪个数字？ :: 35 | 35
What is the sum of the dots on opposite faces of a standard die? | 普通骰子相对两面的点数之和是多少？ :: 7 | 7
What do you call a baby kangaroo? | 英语里怎么称呼小袋鼠？ :: A joey | Joey（小袋鼠）
How many sides do two separate triangles have in total? | 两个分开的三角形一共有几条边？ :: Six | 六条
Which planet do we live on? | 我们住在哪颗行星上？ :: Earth | 地球
Which compass direction is opposite east? | 哪个方向和东相反？ :: West | 西
I'm full of holes but can still hold water. What am I? | 我浑身是洞，却能吸住水。我是什么？ :: A sponge | 海绵
What colour do you get by mixing blue and yellow paint? | 蓝色和黄色颜料混合后会变成什么颜色？ :: Green | 绿色
What shape has no straight sides and no corners? Name the common round one. | 没有直边也没有角的常见圆形是什么？ :: A circle | 圆形
How many minutes are in a quarter of an hour? | 一刻钟有几分钟？ :: 15 | 15 分钟
On a piano, which two colours are the keys usually? | 钢琴的琴键通常是哪两种颜色？ :: Black and white | 黑色和白色
What goes up every birthday? | 每过一次生日，什么就会增加？ :: Your age | 年龄
How many players from one team are on court in standard doubles badminton? | 标准羽毛球双打中，每队有几个人在场上？ :: Two | 两个人
What is the capital of Australia? | 澳大利亚的首都是哪座城市？ :: Canberra | 堪培拉
What family member is your mother's mother? | 妈妈的妈妈该怎么称呼？ :: Your grandmother | 外婆／姥姥
How many days do a week and a weekend add up to? | 一个星期再加一个周末，一共有几天？ :: Nine | 九天
What is three dozen? | 三打是多少？ :: 36 | 36
Which English letter sounds like a small insect that makes honey? | 哪个英文字母的读音像“蜜蜂”的英文？ :: B (bee) | B（bee）
How many legs do three spiders have in total? | 三只蜘蛛一共有多少条腿？ :: 24 | 24 条
Which Australian native animal has a flat bill and lays eggs? | 哪种澳大利亚本土动物有扁扁的嘴，还会下蛋？ :: Platypus | 鸭嘴兽
Which season in Melbourne includes December? | 在墨尔本，十二月属于哪个季节？ :: Summer | 夏天
At what temperature does pure water normally freeze, in degrees Celsius? | 通常情况下，纯水在多少摄氏度结冰？ :: 0°C | 零摄氏度
Which planet is commonly called the Red Planet? | 哪颗行星通常被叫作“红色星球”？ :: Mars | 火星
How many sides are there on an octagon? | 八边形有几条边？ :: Eight | 八条
Which musical instrument often has six strings and is played by strumming? | 哪种乐器通常有六根弦，可以扫弦弹奏？ :: Guitar | 吉他
What do you call the path that Earth follows around the Sun? | 地球绕太阳运行的路线叫什么？ :: An orbit | 轨道
How many millilitres are in one litre? | 一升等于多少毫升？ :: 1,000 | 一千毫升
Which animal comes after the Rabbit in the Chinese zodiac? | 十二生肖中，兔后面是哪一种动物？ :: Dragon | 龙
How many animals are in the Chinese zodiac cycle? | 十二生肖一共有多少种动物？ :: Twelve | 十二种
What festival is traditionally associated with eating mooncakes? | 传统上，人们在哪个节日吃月饼？ :: Mid-Autumn Festival | 中秋节
Which family member is your father's younger brother? | 爸爸的弟弟该怎么称呼？ :: Your uncle | 叔叔
Which sport uses a shuttlecock? | 哪项运动使用有羽毛的球，也叫 shuttlecock？ :: Badminton | 羽毛球
What does the “www” in a web address stand for? | 网址里的“www”是哪三个英文单词的缩写？ :: World Wide Web | World Wide Web（万维网）
In chess, which piece normally moves one square in any direction? | 国际象棋中，哪枚棋子通常可以往任意方向移动一格？ :: The king | 王
Which country is the city of Kyoto in? | 京都位于哪个国家？ :: Japan | 日本
Which city is home to the Sydney Opera House? | 悉尼歌剧院位于哪座城市？ :: Sydney | 悉尼
How many shoes are in three pairs? | 三双鞋一共有多少只？ :: Six | 六只
What can go around the world while staying in the corner of an envelope? | 什么东西待在信封的一角，却能环游世界？ :: A postage stamp | 邮票
If you overtake the person in second place in a race, what place are you in? | 赛跑时你超过了第二名，现在是第几名？ :: Second | 第二名
Which English letter, pronounced on its own, sounds like what you use to see? | 哪个英文字母单独念起来，和“眼睛”的英文同音？ :: I (eye) | I（eye）
What gets wetter while helping you get dry? | 什么东西帮你擦干身体，自己却越来越湿？ :: A towel | 毛巾
If a pie is cut into eight equal pieces and you eat two, what fraction have you eaten? | 一个派被平均切成八块，你吃了两块，吃了整个派的几分之几？ :: One quarter (two eighths also counts) | 四分之一（八分之二也算）
How many eggs are there in two and a half dozen? | 两打半鸡蛋是多少个？ :: 30 | 30 个
What is the name of the white-and-black bear known for eating bamboo? | 以吃竹子出名的黑白色熊叫什么？ :: Giant panda | 大熊猫
What is the usual name for water in its solid form? | 固态的水通常叫什么？ :: Ice | 冰
Which is heavier, a kilogram of rice or a kilogram of feathers? | 一公斤大米和一公斤羽毛，哪一个更重？ :: They weigh the same | 一样重
What comes next in the pattern 3, 6, 12, 24 if each number doubles? | 3、6、12、24，每次都乘以二，下一项是多少？ :: 48 | 48
In Journey to the West, what animal is the Monkey King? | 《西游记》里的孙悟空是什么动物？ :: A monkey | 猴子
What does 跑步 (pǎo bù) mean in English? | “跑步”用英文怎么说？ :: To run or go running | Run 或 go running
Which instrument has keys, pedals and strings struck by hammers? | 哪种乐器有琴键、踏板，里面靠琴槌敲击琴弦？ :: Acoustic piano | 钢琴
Which common vegetable has “eyes” that can sprout? | 哪种常见蔬菜的“眼睛”会发芽？ :: A potato | 土豆
What’s the name of the number you get by multiplying any number by zero? | 任意一个数乘以零，结果是多少？ :: Zero | 零
What is the first element in the periodic table? | 元素周期表中排在第一位的元素是什么？ :: Hydrogen | 氢
What does the letter M stand for in “MP” when a camera is rated at 16 MP? | 相机标称 16 MP 时，M 代表什么数量？ :: Mega, or million | Mega，也就是百万`),
  familyTrivia: rows(`
Show a family photo. Ask everyone which celebration it was taken at. | 展示一张家庭照。请大家猜这是什么庆祝活动。
Zoom into a household object. Ask every team to name it. | 放大一件家用品的一部分。请各队猜猜是什么。
Play a short clip of a family favourite. Ask for the song title. | 播放一小段家人熟悉的歌曲。请大家猜歌名。
Show a holiday photo. Ask everyone to name the destination. | 展示一张度假照。请大家猜猜是在哪里拍的。
Ask how many people are in a group photo, then show it. | 先问合照里有几个人，再把照片展示出来。
Name three ingredients in a family dish. Ask everyone to name the dish. | 说出一道家常菜里的三种食材。请大家猜菜名。
Read out three items from someone's usual takeaway order, then ask whose order it is. | 说出一位家人常点的三样外卖，请大家猜这是谁的点单。
Read a phrase someone in the family often says and ask people to name who says it. | 模仿家里某人常说的一句话，请大家猜是谁的口头禅。
Pick a family holiday and ask which relative organised the trip. | 选一次家庭旅行，问大家是哪位亲友组织的。
Show a childhood photo of someone present and ask the teams to identify them. | 展示一张在场某人的童年照，请各队认一认是谁。
Find an old birthday photo and ask which cake flavour was served. | 找一张以前的生日照，问当时吃的是什么口味的蛋糕。
Bring out a souvenir and ask who chose it. | 拿出一件纪念品，请大家猜是谁选的。
Ask for one thing your family usually packs first before a long drive. Record the host's answer before asking. | 问全家开长途车前通常最先装什么。主持人先写好答案。
Describe one person's usual breakfast and ask which family member eats it. | 描述一位家人的常见早餐，请大家猜是谁吃的。
Ask a guest to name their favourite family meal privately, then get teams to predict their answer. | 请一位来宾私下写自己最喜欢的家庭聚餐菜色，再让各队猜答案。
Show a close-up of an object from someone's hobby and ask which hobby it belongs to. | 展示某位家人的爱好用品特写，问这和哪项爱好有关。
Pick a family photo and ask which person took the picture. | 选一张家庭照，请大家猜拍照的人是谁。
Ask a guest privately for their childhood nickname and let teams see if they know it. | 私下问一位来宾小时候的小名，再让各队猜一猜。`),
  herd: rows(`
What's the first snack to disappear at a family party? | 家庭聚会上哪种零食最先被吃完？
Name something people always forget to pack | 说一样大家旅行时总忘了带的东西
What's the most popular dumpling filling? | 最受欢迎的饺子馅是什么？
Name a food that tastes better the next day | 说一种隔天更好吃的食物
What's the first thing people do at the beach? | 大家到海滩后通常先做什么？
Name an animal people draw from memory | 说一种大家不用参考就会画的动物
What flavour should every ice cream shop sell? | 每家冰淇淋店都该卖哪种口味？
Name something people keep in the fridge door | 说一样大家常放在冰箱门上的东西
Which room takes the longest to clean? | 哪个房间最难打扫？
Name a colour that says “party” | 说一种让人想到派对的颜色
Name a song everyone seems to know | 说一首大家好像都知道的歌
What's the best thing to eat on a rainy day? | 下雨天吃什么最好？
Name something people take out of their pockets before doing laundry. | 说一样大家洗衣服前会从口袋里掏出来的东西。
What condiment always ends up on the table? | 餐桌上最常出现哪种调味料？
What's the first word you picture when you hear “school holiday”? | 听到“学校放假”，你先想到哪个词？
What item in the house always goes missing? | 家里哪样东西最容易找不到？
Name the safest colour choice for a new phone case. | 新手机壳选什么颜色最不容易出错？
Name a food you'd actually be happy to eat cold. | 说一样凉了吃也好吃的食物。
Which smell makes you think of breakfast? | 哪种气味最容易让你想到早餐？
Name something people put on a pancake. | 说一样大家会放在薄饼上的东西。
What snack would you want most at the movies? | 看电影时你最想吃什么零食？
Name something people do while waiting for a bus. | 说一件大家等公交车时常做的事。
What object is hardest to wrap as a present? | 哪种东西最难用包装纸包成礼物？
What dish would you choose to share with the whole table? | 你会点哪道菜给一桌人一起吃？
Name an animal that looks like it has a good sense of humour. | 说一种看起来很有幽默感的动物。
Name a vegetable kids often leave on their plate. | 说一种孩子经常剩在盘里的蔬菜。
Which topping makes toast better? | 烤面包上加什么最好吃？
What colour umbrella is easiest to spot in a crowd? | 什么颜色的伞在人群中最显眼？
Name something you'd find under a sofa cushion. | 说一样可能在沙发垫下面找到的东西。
What’s the most likely excuse for turning up late? | 迟到最常用的借口是什么？
Which drink would most people put in a thermos? | 大多数人会在保温瓶里装什么饮料？
What piece of furniture feels best after a long day? | 忙了一天之后，哪件家具最让你放松？`),
  props: splitRows(`
Whisk | 打蛋器 :: Wooden spoon | 木勺
Toy dinosaur | 恐龙玩具 :: Small toy car | 小玩具车
Hairbrush | 梳子 :: Paintbrush | 画笔
Stress ball | 解压球 :: Tennis ball | 网球
Rubber duck | 橡皮鸭 :: Plastic cup | 塑料杯
Clothes peg | 晾衣夹 :: Key ring | 钥匙圈
Rolled-up sock | 卷起来的袜子 :: Folded tea towel | 折起来的茶巾
Empty tape roll | 空胶带卷 :: Toilet paper tube | 卫生纸纸芯
Oven mitt | 隔热手套 :: Winter glove | 冬天戴的手套
Small funnel | 小漏斗 :: Paper cup | 纸杯
Measuring cup | 量杯 :: Small bowl | 小碗
Sponge | 海绵 :: Dishcloth | 洗碗布
Plastic coin | 塑料硬币 :: Button | 纽扣
Reusable straw | 可重复用的吸管 :: Chopstick | 筷子
Eraser | 橡皮擦 :: Pencil sharpener | 卷笔刀
Small notebook | 小笔记本 :: Stack of sticky notes | 一叠便利贴
Cotton ball | 棉球 :: Pom-pom | 绒球
Rubber band | 橡皮筋 :: Hair tie | 发圈
Paint roller sleeve | 油漆滚筒套 :: Cardboard roll | 纸筒
Ping-pong ball | 乒乓球 :: Wooden bead | 木珠
Unused paper napkin | 没用过的餐巾纸 :: Folded handkerchief | 折好的手帕
Toy building brick | 玩具积木 :: Domino | 多米诺骨牌
Small zipper pouch | 拉链小袋 :: Empty glasses case | 空眼镜盒
Reusable cupcake liner | 可重复使用的小蛋糕模 :: Jar lid | 罐盖
Folded paper fan | 折纸扇 :: Folded greeting card | 折叠贺卡
Kitchen tongs | 厨房夹 :: Salad servers | 沙拉叉勺`),
  reactions: splitRows(`
Lift an identical-looking box | 举起一个外观看起来一样的盒子 :: Lightly weighted box | 装了少量物品的盒子 :: Empty box | 空盒子
Wear an oven mitt and touch the mystery object | 戴上隔热手套摸一下神秘物品 :: A crinkly paper bag | 揉起来会响的纸袋 :: A folded towel | 折起来的毛巾
Hold the mystery pack | 拿一下神秘袋 :: A cool wrapped pack | 包好的凉袋 :: A room-temperature wrapped pack | 包好的常温袋
Feel inside your paper bag | 把手伸进纸袋里摸一摸 :: A rubber duck | 橡皮鸭 :: A sponge | 海绵
Press the mystery button under a cloth | 隔着布按一下神秘按钮 :: A soft sponge | 软海绵 :: A smooth plastic lid | 光滑的塑料盖
Lift a covered tray | 端起盖着布的托盘 :: Tray with a folded towel | 放了一条折好毛巾的托盘 :: Empty tray | 空托盘
Squeeze the object under a cloth | 隔着布捏一下物品 :: Rubber squeaky toy | 会吱吱响的橡胶玩具 :: Plain soft toy | 普通软玩具
Put one hand inside a loose sock | 把手伸进一只宽松的袜子 :: A handful of soft cotton balls | 一把软棉球 :: A smaller folded sock | 另一只折好的小袜子
Lift a paper gift bag | 拎起一个纸礼品袋 :: Bag with tissue paper | 装了薄纸的袋子 :: Bag with an empty plastic cup | 装了空塑料杯的袋子
Wear a clean hat for five seconds | 把干净的帽子戴上五秒 :: Hat with a small fabric pom-pom tucked inside | 里面藏了一颗小绒球的帽子 :: Plain hat | 普通帽子
Pull a ribbon out of a bag | 从袋子里拉出一段丝带 :: Ribbon with a soft toy tied to the end | 末端系了软玩具的丝带 :: Plain ribbon | 普通丝带
Turn the mystery object over in your hand | 用手把神秘物品翻个面 :: Soft chenille ball | 柔软的绒线球 :: Smooth table-tennis ball | 光滑的乒乓球
Tap a covered block once | 轻拍一下盖住的方块 :: Block wrapped in bubble wrap | 用气泡膜包住的方块 :: Block wrapped in plain cloth | 用普通布包住的方块
Hold a clean sock on one hand | 把干净的袜子套在一只手上 :: Extra-fluffy sock | 毛绒绒的袜子 :: Ordinary cotton sock | 普通棉袜
Gently rub the fabric inside a bag | 轻轻摸一下袋子里的布料 :: Crinkly fabric | 揉起来沙沙响的布料 :: Soft fleece | 柔软的绒布
Press gently on a covered pad | 轻轻按一下盖住的垫子 :: Memory foam pad | 慢回弹海绵垫 :: Folded tea towel | 折起来的茶巾
Pick up a covered plastic container | 拿起盖住的塑料盒 :: Container with a few toy blocks | 装了几块玩具积木的盒子 :: Container with a folded cloth | 装了折叠布的盒子`),
  drinks: splitRows(`
Take one sip from your own cup | 从自己的杯里喝一小口 :: Diluted lemon water | 淡柠檬水 :: Plain water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Plain sparkling water | 无味气泡水 :: Still water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Diluted apple juice | 稀释苹果汁 :: Plain water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Diluted pear juice | 稀释梨汁 :: Plain water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Lightly mint-infused water | 淡薄荷水 :: Plain water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Lightly cucumber-infused water | 淡黄瓜水 :: Plain water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Diluted white grape juice | 稀释白葡萄汁 :: Plain water | 白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Chilled plain water | 冰过的白水 :: Room-temperature plain water | 常温白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Diluted orange juice in an opaque cup | 用不透明纸杯盛的稀释橙汁 :: Plain water in an opaque cup | 用不透明纸杯盛的白水
Take one sip from your own cup | 从自己的杯里喝一小口 :: Weak, room-temperature rooibos tea | 常温淡路易波士茶 :: Plain water | 白水`),
  signals: rows(`
Straighten the corner of your own card hand | 稍微理齐手里纸牌的一角
Tilt your head to one side | 把头轻轻歪向一边
Tap the table twice with one finger | 用一根手指轻敲桌子两下
Place one elbow on the table | 把一只手肘放到桌上
Look up briefly, then back at your cards | 抬头看一眼，再低头看牌
Move your cards closer together | 把手中的牌稍微收拢
Rest your chin on one hand | 用一只手托下巴
Pick up a drink and put it down again | 举起饮料，再放回桌上
Shift your card hand from one hand to the other | 把手里的纸牌换到另一只手
Square up the bottom edge of your cards twice | 连续两次对齐纸牌的底边
Move your hands a little farther away from the table | 把手稍微往桌边外移
Grip your cards by the bottom edge for a moment | 暂时用手捏住纸牌的底边
Tap one corner of your own card hand with your thumb | 用拇指轻点手中牌的一角
Raise both shoulders briefly | 轻轻耸一下双肩
Turn your head toward a clock or window for a second | 转头看一眼钟或窗户
Rest your free hand on the back of your chair | 把空着的手搭在椅背上
Bring your cards closer to your face for a moment | 暂时把手里的牌拿近一点
Fan your cards wider and close them again | 把牌稍稍张开，再收拢
Switch which elbow rests on the table | 换一边手肘撑在桌上
Brush imaginary crumbs off your own sleeve | 掸一下自己袖子上并不存在的碎屑`),
  codeWords: rows(`
Anchor | 船锚
Apple | 苹果
Artist | 画家
Beach | 海滩
Bee | 蜜蜂
Bell | 铃铛
Bicycle | 自行车
Bird | 鸟
Bridge | 桥
Brush | 刷子
Button | 纽扣
Cake | 蛋糕
Camera | 相机
Candle | 蜡烛
Captain | 船长
Carrot | 胡萝卜
Cave | 山洞
Chair | 椅子
Cloud | 云
Coin | 硬币
Compass | 指南针
Crown | 王冠
Dolphin | 海豚
Door | 门
Dragon | 龙
Drum | 鼓
Duck | 鸭子
Earth | 地球
Engine | 引擎
Feather | 羽毛
Fire | 火
Fish | 鱼
Flower | 花
Forest | 森林
Frog | 青蛙
Garden | 花园
Giraffe | 长颈鹿
Glove | 手套
Grandma | 奶奶
Grass | 草
Hat | 帽子
Honey | 蜂蜜
Ice | 冰
Island | 岛
Key | 钥匙
Kitchen | 厨房
Kite | 风筝
Lantern | 灯笼
Leaf | 叶子
Lemon | 柠檬
Library | 图书馆
Light | 光
Moon | 月亮
Mountain | 山
Mug | 马克杯
Noodles | 面条
Orange | 橙子
Panda | 熊猫
Paper | 纸
Pen | 笔
Penguin | 企鹅
Pillow | 枕头
Pineapple | 菠萝
Planet | 行星
Plate | 盘子
Pocket | 口袋
Popcorn | 爆米花
Rabbit | 兔子
Rain | 雨
Ring | 戒指
River | 河
Robot | 机器人
Rocket | 火箭
Rope | 绳子
Salt | 盐
School | 学校
Shadow | 影子
Shell | 贝壳
Shoe | 鞋
Snow | 雪
Spoon | 勺子
Star | 星星
Stone | 石头
Sun | 太阳
Table | 桌子
Tea | 茶
Tent | 帐篷
Tiger | 老虎
Train | 火车
Tree | 树
Turtle | 乌龟
Umbrella | 雨伞
Watch | 手表
Window | 窗户
Wind | 风
Apron | 围裙
Aunt | 阿姨
Balance | 平衡
Bamboo | 竹子
Bank | 银行
Basket | 篮子
Bat | 蝙蝠
Bean | 豆子
Bin | 垃圾桶
Blanket | 毯子
Boat | 船
Bookstore | 书店
Bottle | 瓶子
Box | 盒子
Bread | 面包
Bubble | 泡泡
Bus | 公交车
Butter | 黄油
Cabin | 小木屋
Calendar | 日历
Castle | 城堡
Chain | 链条
Chalk | 粉笔
Chess | 国际象棋
Chest | 箱子
Chopsticks | 筷子
Clock | 时钟
Coat | 外套
Confetti | 彩纸屑
Cookie | 饼干
Coral | 珊瑚
Curtain | 窗帘
Diamond | 钻石
Diary | 日记
Dinner | 晚餐
Donut | 甜甜圈
Drawer | 抽屉
Dumpling | 饺子
Envelope | 信封
Fence | 栅栏
Film | 电影
Flag | 旗子
Fox | 狐狸
Fridge | 冰箱
Ghost | 鬼
Grapes | 葡萄
Harbour | 港口
Helmet | 头盔
Hook | 钩子
Horse | 马
Keyhole | 钥匙孔
Ladder | 梯子
Laneway | 小巷
Lock | 锁
Lorry | 卡车
Mango | 芒果
Map | 地图
Marble | 弹珠
Mask | 面具
Medal | 奖牌
Mirror | 镜子
Nest | 鸟巢
Notebook | 笔记本
Oven | 烤箱
Package | 包裹
Paint | 颜料
Palace | 宫殿
Parrot | 鹦鹉
Passport | 护照
Paw | 爪子
Peach | 桃子
Pear | 梨
Pepper | 胡椒
Picnic | 野餐
Ping-pong | 乒乓球
Pirate | 海盗
Pizza | 披萨
Puzzle | 谜题
Raincoat | 雨衣
Receipt | 收据
Ribbon | 丝带
Sail | 船帆
Sauce | 酱汁
Scarf | 围巾
Scissors | 剪刀
Scooter | 滑板车
Shark | 鲨鱼
Shelf | 架子
Slide | 滑梯
Sponge | 海绵
Suitcase | 行李箱
Swing | 秋千
Tag | 标签
Temple | 寺庙
Ticket | 门票
Toothbrush | 牙刷
Tram | 电车
Trolley | 手推车
Trumpet | 小号
Tunnel | 隧道
Violin | 小提琴
Wave | 波浪
Wheel | 轮子
Whistle | 哨子
Wings | 翅膀
Yoghurt | 酸奶
Zebra | 斑马`),
  events: rows(`
The lights flickered | 灯闪了一下
The doorbell rang | 门铃响了
The dog barked | 狗叫了
The umbrella fell | 雨伞倒了
The phone buzzed | 手机震动了
Someone dropped a spoon | 有人把勺子掉在地上了
A balloon popped | 气球爆了
The kettle clicked off | 水壶自动关了
A photo was taken | 有人拍了一张照片
The radio went quiet | 收音机突然没声了
Someone knocked on the window | 有人敲了敲窗户
The cat jumped onto a chair | 猫跳到了椅子上
The timer beeped | 计时器响了
The fan stopped | 风扇停了
A cupboard door slammed | 橱柜门砰地关上了
The curtain opened | 窗帘拉开了
The microwave beeped | 微波炉响了
A shoelace snapped | 一根鞋带断了
The washing machine stopped | 洗衣机停了
A picture frame slipped on the wall | 墙上的相框滑歪了
The front step creaked | 门前的台阶吱呀一声
A bell rang outside | 外面的铃响了
A cup tipped over | 一个杯子倒了
A bike rolled past the window | 一辆自行车从窗外经过
Someone tore open an envelope | 有人撕开了一个信封
A tap started dripping | 水龙头开始滴水
A bus pulled up across the road | 一辆公交车在马路对面停了下来
Someone blew out a candle | 有人吹灭了一支蜡烛
The printer fed out a page | 打印机吐出了一页纸
The music switched to a different song | 音乐换成了另一首歌
The oven light went out | 烤箱里的灯熄了
Someone tapped a glass with a spoon | 有人用勺子敲了敲玻璃杯
A pigeon landed on the windowsill | 一只鸽子落在窗台上
The fridge started to hum | 冰箱开始嗡嗡响
A marble rolled under the table | 一颗弹珠滚到了桌子下面
The tram bell sounded | 电车的铃响了
A piece of paper blew off the desk | 一张纸从桌上被风吹走了
Someone unzipped a suitcase | 有人拉开了行李箱的拉链
The sink finished draining | 水槽里的水放完了
A bucket handle clattered | 水桶的提手当啷一响
The wall clock struck the hour | 挂钟敲响了整点
A zip on a raincoat got stuck | 一件雨衣的拉链卡住了
A cupboard light turned on | 橱柜里的灯亮了
Someone sneezed in the hallway | 有人在走廊里打了个喷嚏`),
};

const more = (key, text) => {
  const seen = new Set(bank[key].map((card) => JSON.stringify(card)));
  for (const card of (key === 'trivia' ? splitRows(text) : rows(text))) {
    if (!seen.has(JSON.stringify(card))) bank[key].push(card);
  }
};
more('heads', `
Harry Potter | 哈利·波特
Shrek | 怪物史莱克
Pikachu | 皮卡丘
Mario | 马里奥
Batman | 蝙蝠侠
Iron Man | 钢铁侠
Darth Vader | 达斯·维达
Mr. Bean | 憨豆先生
Sherlock Holmes | 福尔摩斯
Santa Claus | 圣诞老人
Taylor Swift | 泰勒·斯威夫特
Michael Jackson | 迈克尔·杰克逊
Lionel Messi | 梅西
Usain Bolt | 博尔特
Albert Einstein | 爱因斯坦
Jackie Chan | 成龙
Bruce Lee | 李小龙
Charlie Chaplin | 卓别林
Jay Chou | 周杰伦
Shen Teng | 沈腾
Zhao Benshan | 赵本山
Stephen Chow | 周星驰
Andy Lau | 刘德华
Faye Wong | 王菲
Teresa Teng | 邓丽君
Yao Ming | 姚明
Liu Xiang | 刘翔
Li Na | 李娜
Zhu Bajie (Pigsy) | 猪八戒
Tang Sanzang | 唐僧
Nezha | 哪吒
Chang'e | 嫦娥
Guan Yu | 关羽
Zhuge Liang | 诸葛亮
Lin Daiyu | 林黛玉
Judge Bao | 包青天
Lady White Snake | 白娘子
Xiao Yanzi | 小燕子
Pleasant Goat | 喜羊羊
Big Big Wolf | 灰太狼
Briar (Boonie Bears) | 熊大
Confucius | 孔子
Li Bai | 李白
Qin Shi Huang | 秦始皇
Peppa Pig | 小猪佩奇
Captain Barnacles (Octonauts) | 巴克队长（海底小纵队）
Steve (Minecraft) | 史蒂夫（我的世界）
Buzz Lightyear | 巴斯光年
Olaf | 雪宝
Kung Fu Panda | 功夫熊猫
`);
more('songsEn', `
Shake It Off (Taylor Swift) | Shake It Off（泰勒·斯威夫特）
Love Story (Taylor Swift) | Love Story（泰勒·斯威夫特）
Someone Like You (Adele) | Someone Like You（阿黛尔）
Happy (Pharrell Williams) | Happy（法瑞尔·威廉姆斯）
Uptown Funk (Bruno Mars) | Uptown Funk（火星哥）
Umbrella (Rihanna) | Umbrella（蕾哈娜）
Viva la Vida (Coldplay) | Viva la Vida（酷玩乐队）
Hey Jude (The Beatles) | 嘿，朱迪（披头士）
Bohemian Rhapsody (Queen) | 波西米亚狂想曲（皇后乐队）
Baby (Justin Bieber) | Baby（贾斯汀·比伯）
Gangnam Style (PSY) | 江南Style（鸟叔）
Call Me Maybe (Carly Rae Jepsen) | Call Me Maybe
Let It Go (Frozen) | 随它吧（冰雪奇缘）
Shape of You (Ed Sheeran) | Shape of You（黄老板）
Despacito (Luis Fonsi) | 慢慢来（Despacito）
Firework (Katy Perry) | Firework（水果姐）
Single Ladies (Beyoncé) | Single Ladies（碧昂丝）
Counting Stars (OneRepublic) | Counting Stars（共和时代）
Billie Jean (Michael Jackson) | 比莉·琴（迈克尔·杰克逊）
My Heart Will Go On (Céline Dion) | 我心永恒（席琳·迪翁）
Baby Shark (Pinkfong) | 鲨鱼宝宝
Waka Waka (Shakira) | Waka Waka（夏奇拉）
I Want It That Way (Backstreet Boys) | I Want It That Way（后街男孩）
We Will Rock You (Queen) | 我们将震撼你（皇后乐队）
`);
more('songsZh', `
Sweet Honey (Teresa Teng) | 甜蜜蜜（邓丽君）
Goodbye Kiss (Jacky Cheung) | 吻别（张学友）
Water of Forgetting (Andy Lau) | 忘情水（刘德华）
Red Beans (Faye Wong) | 红豆（王菲）
Blue and White Porcelain (Jay Chou) | 青花瓷（周杰伦）
Rice Field (Jay Chou) | 稻香（周杰伦）
Common Jasmine Orange (Jay Chou) | 七里香（周杰伦）
Sunny Day (Jay Chou) | 晴天（周杰伦）
Nunchucks (Jay Chou) | 双截棍（周杰伦）
Stubborn (Mayday) | 倔强（五月天）
Jiangnan (JJ Lin) | 江南（林俊杰）
Ten Years (Eason Chan) | 十年（陈奕迅）
Encounter (Stefanie Sun) | 遇见（孙燕姿）
Childhood (Lo Ta-yu) | 童年（罗大佑）
Boundless Oceans, Vast Skies (Beyond) | 海阔天空（Beyond）
The Waves Still Roar (Mao Ning) | 涛声依旧（毛宁）
Heavenly Road (Han Hong) | 天路（韩红）
The First Snow of 2002 (Dao Lang) | 2002年的第一场雪（刀郎）
The Most Dazzling Folk Style (Phoenix Legend) | 最炫民族风（凤凰传奇）
Little Apple (Chopstick Brothers) | 小苹果（筷子兄弟）
Two Butterflies (Pang Long) | 两只蝴蝶（庞龙）
Good Days (Song Zuying) | 好日子（宋祖英）
Unforgettable Tonight (Li Guyi) | 难忘今宵（李谷一）
Let Us Row Our Oars | 让我们荡起双桨
Friends (Emil Chau) | 朋友（周华健）
Desk Mate (Lao Lang) | 同桌的你（老狼）
Sailor (Zheng Zhihua) | 水手（郑智化）
`);
more('herd', `
Name a famous cartoon cat | 说一只有名的卡通猫
Name a Pixar movie | 说一部皮克斯电影
Name a Jay Chou song | 说一首周杰伦的歌
Name something you'd see at the Spring Festival Gala | 说一样春晚上会看到的东西
Name a Pokémon | 说一只宝可梦
Name a superhero | 说一个超级英雄
Name a character from Journey to the West | 说一个《西游记》里的角色
Name a game you played as a kid | 说一个你小时候玩过的游戏
Name a reason to leave a party early | 说一个提前离开聚会的理由
Name a dumpling filling | 说一种饺子馅
Name something you can't live without | 说一样你离不开的东西
Name a popular pet name for a dog | 说一个常见的狗名
Name a fast-food restaurant | 说一家快餐店
Name a Harry Potter character | 说一个《哈利·波特》里的角色
Name a mobile game | 说一款手机游戏
Name a Disney princess | 说一位迪士尼公主
Name a Chinese New Year food | 说一种过年吃的食物
Name a sport in the Olympics | 说一项奥运会项目
Name something in a hotpot | 说一样火锅里会放的东西
Name a famous landmark | 说一个著名地标
`);
more('match', `
Name a Friends character | 说一个《老友记》里的角色
Name a member of the Monkey King's team | 说一个唐僧取经团队的成员
Name a planet | 说一颗行星
Name a breakfast food | 说一种早餐
Name a musical instrument | 说一种乐器
Name a zodiac animal | 说一个生肖
Name a Marvel hero | 说一个漫威英雄
Name a board game | 说一个桌游
Name a fruit that's red | 说一种红色的水果
Name a famous singer | 说一位有名的歌手
`);
more('trivia', `
Which planet is known as the Red Planet? | 哪颗行星被称为红色星球？ :: Mars | 火星
How many players are on a soccer team on the field? | 一支足球队在场上有几名球员？ :: 11 | 11
What is the name of the toy cowboy in Toy Story? | 《玩具总动员》里的牛仔玩具叫什么？ :: Woody | 胡迪
Which animal is Po in Kung Fu Panda? | 《功夫熊猫》里的阿宝是什么动物？ :: Panda | 熊猫
Who sang "Blue and White Porcelain"? | 《青花瓷》是谁唱的？ :: Jay Chou | 周杰伦
In Journey to the West, what weapon does Sun Wukong use? | 《西游记》里孙悟空用什么兵器？ :: Golden-hoop staff | 金箍棒
How many zodiac animals are there? | 一共有几个生肖？ :: 12 | 12
What colour is Pikachu? | 皮卡丘是什么颜色？ :: Yellow | 黄色
Which Harry Potter house is Harry in? | 哈利·波特在哪个学院？ :: Gryffindor | 格兰芬多
What is the capital of Australia? | 澳大利亚的首都是哪里？ :: Canberra | 堪培拉
In Minecraft, what green creature explodes? | 《我的世界》里会爆炸的绿色怪物是什么？ :: Creeper | 苦力怕
Which festival is famous for mooncakes? | 哪个节日以月饼出名？ :: Mid-Autumn Festival | 中秋节
How many legs does a spider have? | 蜘蛛有几条腿？ :: 8 | 8
Which ocean is the largest? | 哪个大洋最大？ :: Pacific Ocean | 太平洋
Who is the captain of the Octonauts? | 海底小纵队的队长是谁？ :: Captain Barnacles | 巴克队长
What does Pleasant Goat's enemy want to do? | 灰太狼总想做什么？ :: Catch the goats | 抓羊
How many rings are on the Olympic flag? | 奥运五环有几个环？ :: 5 | 5
Which country gave us the game of Tetris? | 俄罗斯方块来自哪个国家？ :: Russia | 俄罗斯
`);

// Lost in Translation decks: each card is the original phrase in one language.
const deckNames = {"sayings": ["Sayings & idioms", "俗语与成语"], "poems": ["Poems & rhymes", "诗词与童谣"], "quotes": ["Famous quotes & catchphrases", "名言与流行语"], "songs": ["Songs", "歌曲"], "screen": ["Movies & TV", "电影与电视"], "books": ["Books & stories", "书籍与故事"], "kids": ["Kids' shows & games", "童年动画与游戏"], "people": ["People & characters", "人物与角色"]};
const added = {
 "sayings": {
  "en": [
   "Break a leg",
   "Hit the nail on the head",
   "It's raining cats and dogs",
   "The ball is in your court",
   "Barking up the wrong tree",
   "Bite the bullet",
   "Once in a blue moon",
   "Let sleeping dogs lie",
   "Burn the midnight oil",
   "It costs an arm and a leg",
   "Easy come, easy go",
   "Every dog has its day",
   "Get cold feet",
   "Jump on the bandwagon",
   "Miss the boat",
   "Pull someone's leg",
   "Sit on the fence",
   "Speak of the devil",
   "The best of both worlds",
   "Through thick and thin",
   "Time flies when you're having fun",
   "You can't have your cake and eat it too",
   "Couch potato",
   "The elephant in the room",
   "Out of the blue",
   "Head in the clouds",
   "Cool as a cucumber",
   "Like two peas in a pod",
   "A blessing in disguise",
   "Call it a day",
   "Go the extra mile",
   "Hang in there",
   "It's not rocket science",
   "Keep your chin up",
   "On the same page",
   "Piece of the pie",
   "Wild goose chase",
   "Back to square one",
   "Beat around the bush",
   "Saved by the bell",
   "Practice what you preach",
   "Absence makes the heart grow fonder",
   "An apple a day keeps the doctor away",
   "Home is where the heart is",
   "Laughter is the best medicine",
   "Slow and steady wins the race",
   "Don't put off until tomorrow what you can do today",
   "The pen is mightier than the sword"
  ],
  "zh": [
   "胸有成竹",
   "杯弓蛇影",
   "塞翁失马，焉知非福",
   "三人行必有我师",
   "千里之行，始于足下",
   "半途而废",
   "熟能生巧",
   "入乡随俗",
   "画饼充饥",
   "望梅止渴",
   "车到山前必有路",
   "不入虎穴，焉得虎子",
   "情人眼里出西施",
   "竹篮打水一场空",
   "哑巴吃黄连——有苦说不出",
   "小葱拌豆腐——一清二白",
   "肉包子打狗——有去无回",
   "黄鼠狼给鸡拜年——没安好心",
   "孔夫子搬家——净是书",
   "猪八戒照镜子——里外不是人",
   "班门弄斧",
   "三心二意",
   "七上八下",
   "九牛一毛",
   "五花八门",
   "对症下药",
   "卧虎藏龙",
   "闻鸡起舞",
   "东施效颦",
   "杞人忧天",
   "南辕北辙",
   "滥竽充数",
   "朝三暮四",
   "三顾茅庐",
   "草船借箭",
   "破釜沉舟",
   "吃一堑，长一智",
   "好记性不如烂笔头",
   "饭后百步走，活到九十九",
   "早起的鸟儿有虫吃",
   "种瓜得瓜，种豆得豆",
   "磨刀不误砍柴工",
   "心急吃不了热豆腐",
   "远亲不如近邻",
   "一分钱一分货",
   "人是铁，饭是钢"
  ]
 },
 "poems": {
  "en": [
   "Old MacDonald had a farm",
   "Rain, rain, go away, come again another day",
   "London Bridge is falling down",
   "Row, row, row your boat, gently down the stream",
   "Little Bo Peep has lost her sheep",
   "Jack Sprat could eat no fat",
   "Old Mother Hubbard went to the cupboard",
   "Pat-a-cake, pat-a-cake, baker's man",
   "This little piggy went to market",
   "Oranges and lemons, say the bells of St Clement's",
   "Mary, Mary, quite contrary, how does your garden grow?",
   "Little Jack Horner sat in the corner",
   "The Owl and the Pussy-cat went to sea",
   "'Twas the night before Christmas",
   "'Twas brillig, and the slithy toves",
   "Water, water, every where, nor any drop to drink",
   "Two roads diverged in a yellow wood",
   "Hope is the thing with feathers",
   "I think that I shall never see a poem lovely as a tree",
   "A thing of beauty is a joy for ever",
   "Tell me not, in mournful numbers"
  ],
  "zh": [
   "锄禾日当午，汗滴禾下土",
   "鹅，鹅，鹅，曲项向天歌",
   "白毛浮绿水，红掌拨清波",
   "慈母手中线，游子身上衣",
   "离离原上草，一岁一枯荣",
   "月落乌啼霜满天",
   "千山鸟飞绝，万径人踪灭",
   "红豆生南国，春来发几枝",
   "劝君更尽一杯酒，西出阳关无故人",
   "明月几时有？把酒问青天",
   "但愿人长久，千里共婵娟",
   "横看成岭侧成峰，远近高低各不同",
   "不识庐山真面目，只缘身在此山中",
   "春种一粒粟，秋收万颗子",
   "少壮不努力，老大徒伤悲",
   "落红不是无情物，化作春泥更护花",
   "欲把西湖比西子，淡妆浓抹总相宜",
   "接天莲叶无穷碧，映日荷花别样红",
   "停车坐爱枫林晚，霜叶红于二月花",
   "两岸猿声啼不住，轻舟已过万重山",
   "采菊东篱下，悠然见南山",
   "会当凌绝顶，一览众山小",
   "海上生明月，天涯共此时",
   "春风得意马蹄疾，一日看尽长安花",
   "两只老虎，两只老虎，跑得快",
   "小白兔，白又白，两只耳朵竖起来",
   "人之初，性本善"
  ]
 },
 "quotes": {
  "en": [
   "To be, or not to be",
   "All the world's a stage",
   "Romeo, Romeo, wherefore art thou Romeo?",
   "I think, therefore I am",
   "Knowledge is power",
   "I have a dream",
   "One small step for man",
   "Keep calm and carry on",
   "Houston, we have a problem",
   "To infinity and beyond!",
   "I'll be back",
   "May the Force be with you",
   "Just keep swimming",
   "Hakuna matata",
   "You shall not pass!",
   "I am Groot",
   "Life is like a box of chocolates",
   "Bazinga!",
   "How you doin'?",
   "We were on a break!",
   "Expecto Patronum!",
   "Avengers, assemble!",
   "With great power comes great responsibility",
   "Wakanda forever!",
   "There's no place like home",
   "Imagination is more important than knowledge",
   "Be the change you wish to see in the world",
   "Stay hungry, stay foolish",
   "Gotta catch 'em all!",
   "It's-a me, Mario!",
   "Do or do not. There is no try.",
   "Just do it",
   "I'm the king of the world!",
   "Elementary, my dear Watson",
   "Show me the money!",
   "Let the games begin",
   "Ohana means family"
  ],
  "zh": [
   "学而时习之，不亦说乎",
   "有朋自远方来，不亦乐乎",
   "己所不欲，勿施于人",
   "温故而知新",
   "知之为知之，不知为不知",
   "学而不思则罔，思而不学则殆",
   "天下兴亡，匹夫有责",
   "先天下之忧而忧，后天下之乐而乐",
   "路漫漫其修远兮，吾将上下而求索",
   "好好学习，天天向上",
   "失败是成功之母",
   "书山有路勤为径，学海无涯苦作舟",
   "宝剑锋从磨砺出，梅花香自苦寒来",
   "不到长城非好汉",
   "一寸光阴一寸金",
   "读书破万卷，下笔如有神",
   "少年强则国强",
   "世上无难事，只怕有心人",
   "天生我材必有用",
   "我思故我在",
   "不差钱",
   "忽悠，接着忽悠",
   "我想死你们了",
   "做人如果没有梦想，跟咸鱼有什么分别？",
   "开心就好",
   "活到老，学到老",
   "时间就是金钱",
   "知识就是力量",
   "笑一笑，十年少",
   "有志者事竟成"
  ]
 },
 "songs": {
  "en": [
   "Shake It Off (Taylor Swift)",
   "Love Story (Taylor Swift)",
   "Rolling in the Deep (Adele)",
   "Someone Like You (Adele)",
   "Hello (Adele)",
   "Happy (Pharrell Williams)",
   "Uptown Funk (Mark Ronson and Bruno Mars)",
   "Just the Way You Are (Bruno Mars)",
   "Umbrella (Rihanna)",
   "Viva la Vida (Coldplay)",
   "Yellow (Coldplay)",
   "Hey Jude (The Beatles)",
   "Yesterday (The Beatles)",
   "Bohemian Rhapsody (Queen)",
   "We Will Rock You (Queen)",
   "Baby (Justin Bieber)",
   "Gangnam Style (PSY)",
   "Call Me Maybe (Carly Rae Jepsen)",
   "Let It Go (Frozen)",
   "Shape of You (Ed Sheeran)",
   "Perfect (Ed Sheeran)",
   "Despacito (Luis Fonsi)",
   "Firework (Katy Perry)",
   "Roar (Katy Perry)",
   "Party in the U.S.A. (Miley Cyrus)",
   "Single Ladies (Beyoncé)",
   "Counting Stars (OneRepublic)",
   "Wake Me Up (Avicii)",
   "Mr. Brightside (The Killers)",
   "Hey There Delilah (Plain White T's)",
   "I Gotta Feeling (The Black Eyed Peas)",
   "Sugar (Maroon 5)",
   "See You Again (Wiz Khalifa and Charlie Puth)",
   "Can't Stop the Feeling! (Justin Timberlake)",
   "Billie Jean (Michael Jackson)",
   "Dancing Queen (ABBA)",
   "My Heart Will Go On (Céline Dion)",
   "Baby Shark (Pinkfong)",
   "Old Town Road (Lil Nas X)",
   "Shallow (Lady Gaga and Bradley Cooper)",
   "Hips Don't Lie (Shakira)",
   "Waka Waka (Shakira)",
   "Somewhere Over the Rainbow",
   "I Want It That Way (Backstreet Boys)",
   "Bye Bye Bye (NSYNC)",
   "...Baby One More Time (Britney Spears)",
   "Wannabe (Spice Girls)",
   "Halo (Beyoncé)",
   "Thriller (Michael Jackson)"
  ],
  "zh": [
   "《月亮代表我的心》（邓丽君）",
   "《甜蜜蜜》（邓丽君）",
   "《吻别》（张学友）",
   "《忘情水》（刘德华）",
   "《红豆》（王菲）",
   "《传奇》（王菲）",
   "《青花瓷》（周杰伦）",
   "《稻香》（周杰伦）",
   "《七里香》（周杰伦）",
   "《晴天》（周杰伦）",
   "《菊花台》（周杰伦）",
   "《双截棍》（周杰伦）",
   "《倔强》（五月天）",
   "《江南》（林俊杰）",
   "《十年》（陈奕迅）",
   "《遇见》（孙燕姿）",
   "《日不落》（蔡依林）",
   "《爱如潮水》（张信哲）",
   "《外面的世界》（齐秦）",
   "《童年》（罗大佑）",
   "《海阔天空》（Beyond）",
   "《真的爱你》（Beyond）",
   "《涛声依旧》（毛宁）",
   "《征服》（那英）",
   "《天路》（韩红）",
   "《2002年的第一场雪》（刀郎）",
   "《最炫民族风》（凤凰传奇）",
   "《小苹果》（筷子兄弟）",
   "《两只蝴蝶》（庞龙）",
   "《好日子》（宋祖英）",
   "《难忘今宵》（李谷一）",
   "《让我们荡起双桨》",
   "《一剪梅》（费玉清）",
   "《爱》（小虎队）",
   "《心太软》（任贤齐）",
   "《我的未来不是梦》（张雨生）",
   "《一场游戏一场梦》（王杰）",
   "《潇洒走一回》（叶倩文）",
   "《水手》（郑智化）",
   "《同桌的你》（老狼）",
   "《那些花儿》（朴树）",
   "《飞得更高》（汪峰）",
   "《泡沫》（邓紫棋）",
   "《演员》（薛之谦）",
   "《朋友》（周华健）",
   "《当》（动力火车）",
   "《至少还有你》（林忆莲）",
   "《后来》（刘若英）"
  ]
 },
 "screen": {
  "en": [
   "Shrek",
   "Up",
   "Inside Out",
   "Coco",
   "Zootopia",
   "Kung Fu Panda",
   "Despicable Me",
   "Minions",
   "Monsters, Inc.",
   "The Incredibles",
   "WALL-E",
   "Ratatouille",
   "Cars",
   "Moana",
   "Avatar",
   "Titanic",
   "Jurassic Park",
   "Star Wars",
   "The Avengers",
   "Iron Man",
   "Spider-Man",
   "Black Panther",
   "Pirates of the Caribbean",
   "The Lord of the Rings",
   "The Hunger Games",
   "Transformers",
   "Night at the Museum",
   "Mean Girls",
   "High School Musical",
   "The Devil Wears Prada",
   "Mamma Mia!",
   "Now You See Me",
   "The Greatest Showman",
   "La La Land",
   "Inception",
   "Back to the Future",
   "E.T. the Extra-Terrestrial",
   "Friends",
   "The Office",
   "The Big Bang Theory",
   "Modern Family",
   "How I Met Your Mother",
   "Glee",
   "Doctor Who",
   "Sherlock",
   "Mr. Bean",
   "MasterChef",
   "The Simpsons",
   "Fast & Furious",
   "Mission: Impossible",
   "James Bond",
   "Charlie's Angels",
   "Ghostbusters",
   "Men in Black",
   "The Truman Show",
   "Jumanji"
  ],
  "zh": [
   "《西游记》",
   "《红楼梦》",
   "《三国演义》",
   "《水浒传》",
   "《还珠格格》",
   "《新白娘子传奇》",
   "《射雕英雄传》",
   "《神雕侠侣》",
   "《天龙八部》",
   "《鹿鼎记》",
   "《包青天》",
   "《渴望》",
   "《编辑部的故事》",
   "《我爱我家》",
   "《家有儿女》",
   "《武林外传》",
   "《甄嬛传》",
   "《琅琊榜》",
   "《士兵突击》",
   "《宰相刘罗锅》",
   "《铁齿铜牙纪晓岚》",
   "《情深深雨濛濛》",
   "《流星花园》",
   "《大话西游》",
   "《少林足球》",
   "《功夫》",
   "《唐伯虎点秋香》",
   "《英雄》",
   "《卧虎藏龙》",
   "《霸王别姬》",
   "《人在囧途》",
   "《泰囧》",
   "《夏洛特烦恼》",
   "《西虹市首富》",
   "《飞驰人生》",
   "《你好，李焕英》",
   "《流浪地球》",
   "《疯狂的石头》",
   "《让子弹飞》",
   "《大闹天宫》",
   "《春节联欢晚会》",
   "《快乐大本营》",
   "《非诚勿扰》",
   "《中国好声音》",
   "《舌尖上的中国》",
   "《新闻联播》",
   "《动物世界》",
   "《正大综艺》"
  ]
 },
 "books": {
  "en": [
   "Harry Potter and the Chamber of Secrets",
   "Harry Potter and the Prisoner of Azkaban",
   "The Chronicles of Narnia",
   "The Hobbit",
   "Peter Pan",
   "Green Eggs and Ham",
   "Sherlock Holmes",
   "Pride and Prejudice",
   "Romeo and Juliet",
   "Little Women",
   "The Little Prince",
   "Percy Jackson",
   "Goosebumps",
   "Treasure Island",
   "Robinson Crusoe",
   "Cinderella",
   "Snow White and the Seven Dwarfs",
   "The Ugly Duckling",
   "The Tortoise and the Hare",
   "The Boy Who Cried Wolf",
   "Goldilocks and the Three Bears",
   "Jack and the Beanstalk",
   "Little Red Riding Hood",
   "The Three Little Pigs",
   "Hansel and Gretel",
   "The Emperor's New Clothes",
   "Pinocchio",
   "The Jungle Book",
   "Black Beauty",
   "Anne of Green Gables",
   "The Secret Garden",
   "A Christmas Carol",
   "Twenty Thousand Leagues Under the Seas",
   "Around the World in Eighty Days",
   "Gulliver's Travels"
  ],
  "zh": [
   "《三字经》",
   "《弟子规》",
   "《唐诗三百首》",
   "《安徒生童话》",
   "《格林童话》",
   "《十万个为什么》",
   "《新华字典》",
   "《小王子》",
   "《哈利·波特》",
   "《三体》",
   "《围城》",
   "《平凡的世界》",
   "《骆驼祥子》",
   "《三毛流浪记》",
   "《故事会》",
   "《读者》",
   "《意林》",
   "《儿童文学》",
   "《封神演义》",
   "《聊斋志异》",
   "《山海经》",
   "《孙子兵法》",
   "《论语》",
   "《伊索寓言》",
   "《一千零一夜》",
   "《鲁滨逊漂流记》",
   "《海底两万里》",
   "《福尔摩斯探案集》",
   "《窗边的小豆豆》"
  ]
 },
 "kids": {
  "en": [
   "Octonauts",
   "Peppa Pig",
   "Bluey",
   "Paw Patrol",
   "Thomas the Tank Engine",
   "Bob the Builder",
   "Teletubbies",
   "Sesame Street",
   "SpongeBob SquarePants",
   "Dora the Explorer",
   "Pokémon",
   "Pokémon Go",
   "Minecraft",
   "Roblox",
   "Angry Birds",
   "Fruit Ninja",
   "Candy Crush",
   "Super Mario",
   "Mario Kart",
   "Tetris",
   "Pac-Man",
   "The Sims",
   "Animal Crossing",
   "Plants vs. Zombies",
   "Temple Run",
   "Subway Surfers",
   "Lego",
   "Barbie",
   "Hot Wheels",
   "Tamagotchi",
   "Rubik's Cube",
   "Monopoly",
   "Jenga",
   "Uno",
   "Hide and seek",
   "Simon says",
   "Duck, duck, goose",
   "Musical chairs",
   "Wii Sports",
   "Just Dance",
   "Flappy Bird",
   "Tom and Jerry",
   "Scooby-Doo",
   "Ben 10",
   "Phineas and Ferb",
   "Pingu",
   "Postman Pat",
   "Fireman Sam",
   "Scrabble",
   "Snakes and ladders"
  ],
  "zh": [
   "《葫芦娃》",
   "《黑猫警长》",
   "《大头儿子和小头爸爸》",
   "《蓝猫淘气三千问》",
   "《喜羊羊与灰太狼》",
   "《熊出没》",
   "《舒克和贝塔》",
   "《邋遢大王奇遇记》",
   "《天线宝宝》",
   "《中华小当家》",
   "《数码宝贝》",
   "《圣斗士星矢》",
   "《灌篮高手》",
   "《名侦探柯南》",
   "《樱桃小丸子》",
   "《蜡笔小新》",
   "《大风车》",
   "《七巧板》",
   "《小龙人》",
   "《猪猪侠》",
   "《巴拉拉小魔仙》",
   "《海尔兄弟》",
   "《阿凡提的故事》",
   "《一休哥》",
   "跳房子",
   "丢手绢",
   "老鹰捉小鸡",
   "跳皮筋",
   "弹玻璃珠",
   "拍画片",
   "踢毽子",
   "翻花绳",
   "红白机",
   "魂斗罗",
   "超级玛丽",
   "坦克大战",
   "俄罗斯方块",
   "贪吃蛇",
   "小霸王学习机",
   "QQ农场偷菜",
   "植物大战僵尸",
   "开心消消乐",
   "王者荣耀",
   "欢乐斗地主",
   "连连看",
   "跳一跳",
   "大富翁"
  ]
 },
 "people": {
  "en": [
   "Harry Potter",
   "Hermione Granger",
   "Mickey Mouse",
   "Pikachu",
   "Mario",
   "Batman",
   "Superman",
   "Iron Man",
   "Captain America",
   "The Hulk",
   "Yoda",
   "Darth Vader",
   "Gandalf",
   "Captain Jack Sparrow",
   "Sherlock Holmes",
   "Santa Claus",
   "Taylor Swift",
   "Beyoncé",
   "Michael Jackson",
   "Elvis Presley",
   "The Beatles",
   "Lionel Messi",
   "Cristiano Ronaldo",
   "Usain Bolt",
   "Serena Williams",
   "Roger Federer",
   "LeBron James",
   "Albert Einstein",
   "Queen Elizabeth II",
   "Steve Jobs",
   "David Attenborough",
   "Gordon Ramsay",
   "Justin Bieber",
   "Ed Sheeran",
   "Adele",
   "Lady Gaga",
   "Tom Cruise",
   "Dwayne \"The Rock\" Johnson",
   "Jackie Chan",
   "Bruce Lee",
   "Charlie Chaplin",
   "Walt Disney",
   "William Shakespeare",
   "Leonardo da Vinci",
   "Cinderella",
   "Robin Hood",
   "Buzz Lightyear",
   "Woody",
   "Olaf",
   "Winnie-the-Pooh"
  ],
  "zh": [
   "周杰伦",
   "沈腾",
   "赵本山",
   "宋丹丹",
   "冯巩",
   "小沈阳",
   "成龙",
   "李小龙",
   "周星驰",
   "刘德华",
   "张学友",
   "梁朝伟",
   "王菲",
   "邓丽君",
   "姚明",
   "刘翔",
   "李娜",
   "郎平",
   "林丹",
   "张艺谋",
   "葛优",
   "陈佩斯",
   "黄渤",
   "贾玲",
   "倪萍",
   "董卿",
   "撒贝宁",
   "李咏",
   "猪八戒",
   "唐僧",
   "沙和尚",
   "哪吒",
   "嫦娥",
   "关羽",
   "诸葛亮",
   "曹操",
   "武松",
   "林黛玉",
   "贾宝玉",
   "包青天",
   "白娘子",
   "小燕子",
   "济公",
   "喜羊羊",
   "灰太狼",
   "熊大",
   "光头强",
   "孔子",
   "李白",
   "杜甫",
   "苏轼",
   "秦始皇",
   "花木兰",
   "鲁迅",
   "杨利伟"
  ]
 }
};
const oldBooks = { en: new Set(["Alice’s Adventures in Wonderland", "Charlie and the Chocolate Factory", "Charlotte’s Web", "Diary of a Wimpy Kid", "Harry Potter and the Philosopher’s Stone", "Matilda", "Paddington", "Stuart Little", "The Cat in the Hat", "The Gruffalo", "The Jungle Book", "The Very Hungry Caterpillar", "The Wizard of Oz", "Where the Wild Things Are", "Winnie-the-Pooh"]), zh: new Set(["《三国演义》", "《城南旧事》", "《水浒传》", "《神笔马良》", "《红楼梦》", "《草房子》", "《西游记》"]) };
const translationDecks = {};
for (const id of Object.keys(deckNames)) translationDecks[id] = { names: deckNames[id], en: [], zh: [] };
for (const language of ['en', 'zh']) {
  const old = translationPrompts[language];
  translationDecks.sayings[language].push(...old.sayings);
  translationDecks.poems[language].push(...old.poetry);
  for (const title of old.titles) translationDecks[oldBooks[language].has(title) ? 'books' : 'screen'][language].push(title);
  for (const id of Object.keys(added)) translationDecks[id][language].push(...added[id][language]);
}
const used = { en: new Set(), zh: new Set() };
for (const deck of Object.values(translationDecks)) {
  for (const language of ['en', 'zh']) {
    deck[language] = deck[language].filter((card) => !used[language].has(card) && used[language].add(card));
  }
}

bank.sketchDetails = {
  hat: [
    ['🎩', ['Top hat', '高礼帽']], ['🧢', ['Baseball cap', '棒球帽']], ['👑', ['Crown', '皇冠']],
    ['👒', ['Sun hat', '遮阳帽']], ['🪖', ['Helmet', '头盔']], ['🎓', ['Graduation cap', '学士帽']],
  ],
  glasses: [
    ['round', ['Round glasses', '圆框眼镜']], ['square', ['Square glasses', '方框眼镜']],
    ['none', ['No glasses', '没戴眼镜']], ['sunglasses', ['Sunglasses', '墨镜']],
  ],
  coat: [
    ['#932b44', ['Red coat', '红色外套']], ['#286888', ['Blue coat', '蓝色外套']], ['#36764f', ['Green coat', '绿色外套']],
    ['#75489a', ['Purple coat', '紫色外套']], ['#b98912', ['Yellow coat', '黄色外套']],
  ],
  pattern: [
    ['stripes', ['Stripes', '条纹']], ['dots', ['Polka dots', '圆点']],
    ['plain', ['Plain fabric', '纯色布料']], ['checks', ['Check pattern', '方格图案']],
  ],
  badge: [
    ['★', ['Star badge', '星形徽章']], ['♥', ['Heart badge', '心形徽章']], ['◆', ['Diamond badge', '菱形徽章']],
    ['●', ['Round badge', '圆形徽章']], ['▲', ['Triangle badge', '三角形徽章']],
  ],
  bag: [
    ['👜', ['Handbag', '手提袋']], ['🎒', ['Backpack', '双肩包']], ['💼', ['Briefcase', '公文包']],
    ['🧺', ['Basket', '篮子']], ['🛍️', ['Shopping bags', '购物袋']],
  ],
};

globalThis.GAME_NIGHT_CARDS = { bank, translationDecks, pinyin: {"胸有成竹": "xiōng yǒu chéng zhú", "杯弓蛇影": "bēi gōng shé yǐng", "塞翁失马": "sài wēng shī mǎ", "焉知非福": "yān zhī fēi fú", "三人行必有我师": "sān rén xíng bì yǒu wǒ shī", "千里之行": "qiān lǐ zhī xíng", "始于足下": "shǐ yú zú xià", "半途而废": "bàn tú ér fèi", "熟能生巧": "shú néng shēng qiǎo", "入乡随俗": "rù xiāng suí sú", "画饼充饥": "huà bǐng chōng jī", "车到山前必有路": "chē dào shān qián bì yǒu lù", "不入虎穴": "bù rù hǔ xué", "焉得虎子": "yān dé hǔ zi", "情人眼里出西施": "qíng rén yǎn lǐ chū xī shī", "竹篮打水一场空": "zhú lán dǎ shuǐ yī cháng kōng", "哑巴吃黄连": "yǎ bā chī huáng lián", "有苦说不出": "yǒu kǔ shuō bù chū", "小葱拌豆腐": "xiǎo cōng bàn dòu fǔ", "一清二白": "yī qīng èr bái", "肉包子打狗": "ròu bāo zi dǎ gǒu", "有去无回": "yǒu qù wú huí", "黄鼠狼给鸡拜年": "huáng shǔ láng gěi jī bài nián", "没安好心": "méi ān hǎo xīn", "孔夫子搬家": "kǒng fū zǐ bān jiā", "净是书": "jìng shì shū", "猪八戒照镜子": "zhū bā jiè zhào jìng zi", "里外不是人": "lǐ wài bú shì rén", "三心二意": "sān xīn èr yì", "七上八下": "qī shàng bā xià", "九牛一毛": "jiǔ niú yì máo", "五花八门": "wǔ huā bā mén", "对症下药": "duì zhèng xià yào", "卧虎藏龙": "wò hǔ cáng lóng", "闻鸡起舞": "wén jī qǐ wǔ", "杞人忧天": "qǐ rén yōu tiān", "南辕北辙": "nán yuán běi zhé", "滥竽充数": "làn yú chōng shù", "朝三暮四": "zhāo sān mù sì", "三顾茅庐": "sān gù máo lú", "草船借箭": "cǎo chuán jiè jiàn", "破釜沉舟": "pò fǔ chén zhōu", "吃一堑": "chī yī qiàn", "长一智": "zhǎng yī zhì", "好记性不如烂笔头": "hǎo jì xìng bù rú làn bǐ tóu", "饭后百步走": "fàn hòu bǎi bù zǒu", "活到九十九": "huó dào jiǔ shí jiǔ", "早起的鸟儿有虫吃": "zǎo qǐ de niǎo ér yǒu chóng chī", "种瓜得瓜": "zhòng guā dé guā", "种豆得豆": "zhòng dòu dé dòu", "磨刀不误砍柴工": "mó dāo bù wù kǎn chái gōng", "心急吃不了热豆腐": "xīn jí chī bù liǎo rè dòu fǔ", "远亲不如近邻": "yuǎn qīn bù rú jìn lín", "一分钱一分货": "yī fēn qián yī fēn huò", "人是铁": "rén shì tiě", "饭是钢": "fàn shì gāng", "锄禾日当午": "chú hé rì dāng wǔ", "汗滴禾下土": "hàn dī hé xià tǔ", "鹅": "é", "曲项向天歌": "qū xiàng xiàng tiān gē", "白毛浮绿水": "bái máo fú lǜ shuǐ", "红掌拨清波": "hóng zhǎng bō qīng bō", "慈母手中线": "cí mǔ shǒu zhōng xiàn", "游子身上衣": "yóu zi shēn shàng yī", "离离原上草": "lí lí yuán shàng cǎo", "一岁一枯荣": "yī suì yī kū róng", "月落乌啼霜满天": "yuè luò wū tí shuāng mǎn tiān", "千山鸟飞绝": "qiān shān niǎo fēi jué", "万径人踪灭": "wàn jìng rén zōng miè", "红豆生南国": "hóng dòu shēng nán guó", "春来发几枝": "chūn lái fā jǐ zhī", "劝君更尽一杯酒": "quàn jūn gèng jǐn yī bēi jiǔ", "西出阳关无故人": "xī chū yáng guān wú gù rén", "明月几时有": "míng yuè jǐ shí yǒu", "把酒问青天": "bǎ jiǔ wèn qīng tiān", "千里共婵娟": "qiān lǐ gòng chán juān", "横看成岭侧成峰": "héng kàn chéng lǐng cè chéng fēng", "远近高低各不同": "yuǎn jìn gāo dī gè bù tóng", "不识庐山真面目": "bù shí lú shān zhēn miàn mù", "只缘身在此山中": "zhǐ yuán shēn zài cǐ shān zhōng", "春种一粒粟": "chūn zhòng yī lì sù", "秋收万颗子": "qiū shōu wàn kē zi", "少壮不努力": "shào zhuàng bù nǔ lì", "老大徒伤悲": "lǎo dà tú shāng bēi", "落红不是无情物": "luò hóng bú shì wú qíng wù", "化作春泥更护花": "huà zuò chūn ní gèng hù huā", "欲把西湖比西子": "yù bǎ xī hú bǐ xī zi", "淡妆浓抹总相宜": "dàn zhuāng nóng mǒ zǒng xiāng yí", "接天莲叶无穷碧": "jiē tiān lián yè wú qióng bì", "映日荷花别样红": "yìng rì hé huā bié yàng hóng", "停车坐爱枫林晚": "tíng chē zuò ài fēng lín wǎn", "霜叶红于二月花": "shuāng yè hóng yú èr yuè huā", "两岸猿声啼不住": "liǎng àn yuán shēng tí bú zhù", "轻舟已过万重山": "qīng zhōu yǐ guò wàn zhòng shān", "采菊东篱下": "cǎi jú dōng lí xià", "悠然见南山": "yōu rán jiàn nán shān", "会当凌绝顶": "huì dāng líng jué dǐng", "一览众山小": "yī lǎn zhòng shān xiǎo", "海上生明月": "hǎi shàng shēng míng yuè", "天涯共此时": "tiān yá gòng cǐ shí", "春风得意马蹄疾": "chūn fēng dé yì mǎ tí jí", "一日看尽长安花": "yī rì kàn jǐn cháng ān huā", "跑得快": "pǎo dé kuài", "小白兔": "xiǎo bái tù", "白又白": "bái yòu bái", "两只耳朵竖起来": "liǎng zhǐ ěr duǒ shù qǐ lái", "人之初": "rén zhī chū", "性本善": "xìng běn shàn", "学而时习之": "xué ér shí xí zhī", "不亦说乎": "bù yì yuè hū", "有朋自远方来": "yǒu péng zì yuǎn fāng lái", "不亦乐乎": "bù yì lè hū", "己所不欲": "jǐ suǒ bù yù", "勿施于人": "wù shī yú rén", "温故而知新": "wēn gù ér zhī xīn", "知之为知之": "zhī zhī wéi zhī zhī", "不知为不知": "bù zhī wèi bù zhī", "学而不思则罔": "xué ér bù sī zé wǎng", "思而不学则殆": "sī ér bù xué zé dài", "天下兴亡": "tiān xià xīng wáng", "匹夫有责": "pǐ fū yǒu zé", "先天下之忧而忧": "xiān tiān xià zhī yōu ér yōu", "后天下之乐而乐": "hòu tiān xià zhī lè ér lè", "路漫漫其修远兮": "lù màn màn qí xiū yuǎn xī", "吾将上下而求索": "wú jiāng shàng xià ér qiú suǒ", "好好学习": "hǎo hǎo xué xí", "天天向上": "tiān tiān xiàng shàng", "失败是成功之母": "shī bài shì chéng gōng zhī mǔ", "书山有路勤为径": "shū shān yǒu lù qín wèi jìng", "学海无涯苦作舟": "xué hǎi wú yá kǔ zuò zhōu", "宝剑锋从磨砺出": "bǎo jiàn fēng cóng mó lì chū", "梅花香自苦寒来": "méi huā xiāng zì kǔ hán lái", "不到长城非好汉": "bú dào cháng chéng fēi hǎo hàn", "一寸光阴一寸金": "yī cùn guāng yīn yī cùn jīn", "读书破万卷": "dú shū pò wàn juàn", "下笔如有神": "xià bǐ rú yǒu shén", "少年强则国强": "shào nián qiáng zé guó qiáng", "世上无难事": "shì shàng wú nán shì", "只怕有心人": "zhǐ pà yǒu xīn rén", "天生我材必有用": "tiān shēng wǒ cái bì yǒu yòng", "我思故我在": "wǒ sī gù wǒ zài", "不差钱": "bù chà qián", "忽悠": "hū yōu", "接着忽悠": "jiē zhe hū yōu", "我想死你们了": "wǒ xiǎng sǐ nǐ men le", "做人如果没有梦想": "zuò rén rú guǒ méi yǒu mèng xiǎng", "跟咸鱼有什么分别": "gēn xián yú yǒu shén me fēn bié", "开心就好": "kāi xīn jiù hǎo", "活到老": "huó dào lǎo", "学到老": "xué dào lǎo", "时间就是金钱": "shí jiān jiù shì jīn qián", "知识就是力量": "zhī shí jiù shì lì liàng", "笑一笑": "xiào yī xiào", "十年少": "shí nián shào", "有志者事竟成": "yǒu zhì zhě shì jìng chéng", "邓丽君": "dèng lì jūn", "吻别": "wěn bié", "张学友": "zhāng xué yǒu", "忘情水": "wàng qíng shuǐ", "刘德华": "liú dé huá", "红豆": "hóng dòu", "王菲": "wáng fēi", "传奇": "chuán qí", "周杰伦": "zhōu jié lún", "稻香": "dào xiāng", "七里香": "qī lǐ xiāng", "菊花台": "jú huā tái", "双截棍": "shuāng jié gùn", "倔强": "jué jiàng", "五月天": "wǔ yuè tiān", "江南": "jiāng nán", "林俊杰": "lín jùn jié", "十年": "shí nián", "陈奕迅": "chén yì xùn", "遇见": "yù jiàn", "孙燕姿": "sūn yàn zī", "日不落": "rì bù luò", "蔡依林": "cài yī lín", "爱如潮水": "ài rú cháo shuǐ", "张信哲": "zhāng xìn zhé", "外面的世界": "wài miàn de shì jiè", "齐秦": "qí qín", "罗大佑": "luó dà yòu", "海阔天空": "hǎi kuò tiān kōng", "真的爱你": "zhēn de ài nǐ", "涛声依旧": "tāo shēng yī jiù", "毛宁": "máo níng", "征服": "zhēng fú", "那英": "nà yīng", "天路": "tiān lù", "韩红": "hán hóng", "年的第一场雪": "nián de dì yī cháng xuě", "刀郎": "dāo láng", "最炫民族风": "zuì xuàn mín zú fēng", "凤凰传奇": "fèng huáng chuán qí", "小苹果": "xiǎo píng guǒ", "筷子兄弟": "kuài zi xiōng dì", "两只蝴蝶": "liǎng zhǐ hú dié", "庞龙": "páng lóng", "好日子": "hǎo rì zi", "宋祖英": "sòng zǔ yīng", "难忘今宵": "nán wàng jīn xiāo", "李谷一": "lǐ gǔ yī", "一剪梅": "yī jiǎn méi", "费玉清": "fèi yù qīng", "爱": "ài", "小虎队": "xiǎo hǔ duì", "心太软": "xīn tài ruǎn", "任贤齐": "rèn xián qí", "张雨生": "zhāng yǔ shēng", "一场游戏一场梦": "yī cháng yóu xì yì cháng mèng", "王杰": "wáng jié", "潇洒走一回": "xiāo sǎ zǒu yī huí", "叶倩文": "yè qiàn wén", "水手": "shuǐ shǒu", "郑智化": "zhèng zhì huà", "同桌的你": "tóng zhuō de nǐ", "老狼": "lǎo láng", "那些花儿": "nà xiē huā ér", "朴树": "pǔ shù", "飞得更高": "fēi dé gèng gāo", "汪峰": "wāng fēng", "泡沫": "pào mò", "邓紫棋": "dèng zǐ qí", "演员": "yǎn yuán", "薛之谦": "xuē zhī qiān", "周华健": "zhōu huá jiàn", "当": "dāng", "动力火车": "dòng lì huǒ chē", "至少还有你": "zhì shǎo hái yǒu nǐ", "林忆莲": "lín yì lián", "后来": "hòu lái", "刘若英": "liú ruò yīng", "还珠格格": "huán zhū gé gé", "新白娘子传奇": "xīn bái niáng zǐ chuán qí", "射雕英雄传": "shè diāo yīng xióng zhuàn", "神雕侠侣": "shén diāo xiá lǚ", "天龙八部": "tiān lóng bā bù", "鹿鼎记": "lù dǐng jì", "包青天": "bāo qīng tiān", "渴望": "kě wàng", "编辑部的故事": "biān jí bù de gù shì", "我爱我家": "wǒ ài wǒ jiā", "家有儿女": "jiā yǒu ér nǚ", "武林外传": "wǔ lín wài zhuàn", "甄嬛传": "zhēn huán chuán", "琅琊榜": "láng yá bǎng", "士兵突击": "shì bīng tū jī", "宰相刘罗锅": "zǎi xiàng liú luó guō", "铁齿铜牙纪晓岚": "tiě chǐ tóng yá jì xiǎo lán", "情深深雨濛濛": "qíng shēn shēn yǔ méng méng", "流星花园": "liú xīng huā yuán", "大话西游": "dà huà xī yóu", "唐伯虎点秋香": "táng bó hǔ diǎn qiū xiāng", "英雄": "yīng xióng", "霸王别姬": "bà wáng bié jī", "人在囧途": "rén zài jiǒng tú", "泰囧": "tài jiǒng", "夏洛特烦恼": "xià luò tè fán nǎo", "西虹市首富": "xī hóng shì shǒu fù", "飞驰人生": "fēi chí rén shēng", "疯狂的石头": "fēng kuáng de shí tou", "让子弹飞": "ràng zǐ dàn fēi", "春节联欢晚会": "chūn jié lián huān wǎn huì", "快乐大本营": "kuài lè dà běn yíng", "非诚勿扰": "fēi chéng wù rǎo", "中国好声音": "zhōng guó hǎo shēng yīn", "舌尖上的中国": "shé jiān shàng de zhōng guó", "新闻联播": "xīn wén lián bō", "动物世界": "dòng wù shì jiè", "正大综艺": "zhèng dà zōng yì", "三字经": "sān zì jīng", "弟子规": "dì zǐ guī", "唐诗三百首": "táng shī sān bǎi shǒu", "安徒生童话": "ān tú shēng tóng huà", "格林童话": "gé lín tóng huà", "十万个为什么": "shí wàn gè wèi shén me", "新华字典": "xīn huá zì diǎn", "小王子": "xiǎo wáng zǐ", "三体": "sān tǐ", "围城": "wéi chéng", "平凡的世界": "píng fán de shì jiè", "骆驼祥子": "luò tuó xiáng zi", "三毛流浪记": "sān máo liú làng jì", "故事会": "gù shì huì", "读者": "dú zhě", "意林": "yì lín", "儿童文学": "ér tóng wén xué", "封神演义": "fēng shén yǎn yì", "聊斋志异": "liáo zhāi zhì yì", "山海经": "shān hǎi jīng", "孙子兵法": "sūn zi bīng fǎ", "论语": "lún yǔ", "伊索寓言": "yī suǒ yù yán", "一千零一夜": "yī qiān líng yī yè", "鲁滨逊漂流记": "lǔ bīn xùn piāo liú jì", "海底两万里": "hǎi dǐ liǎng wàn lǐ", "福尔摩斯探案集": "fú ěr mó sī tàn àn jí", "窗边的小豆豆": "chuāng biān de xiǎo dòu dòu", "葫芦娃": "hú lú wá", "大头儿子和小头爸爸": "dà tóu ér zi hé xiǎo tóu bà bà", "蓝猫淘气三千问": "lán māo táo qì sān qiān wèn", "喜羊羊与灰太狼": "xǐ yáng yáng yǔ huī tài láng", "舒克和贝塔": "shū kè hé bèi tǎ", "邋遢大王奇遇记": "lā tā dà wáng qí yù jì", "天线宝宝": "tiān xiàn bǎo bǎo", "中华小当家": "zhōng huá xiǎo dāng jiā", "数码宝贝": "shù mǎ bǎo bèi", "圣斗士星矢": "shèng dòu shì xīng shǐ", "灌篮高手": "guàn lán gāo shǒu", "名侦探柯南": "míng zhēn tàn kē nán", "樱桃小丸子": "yīng táo xiǎo wán zi", "蜡笔小新": "là bǐ xiǎo xīn", "大风车": "dà fēng chē", "七巧板": "qī qiǎo bǎn", "小龙人": "xiǎo lóng rén", "猪猪侠": "zhū zhū xiá", "巴拉拉小魔仙": "bā lā lā xiǎo mó xiān", "海尔兄弟": "hǎi ěr xiōng dì", "阿凡提的故事": "ā fán tí de gù shì", "一休哥": "yī xiū gē", "跳房子": "tiào fáng zi", "丢手绢": "diū shǒu juàn", "老鹰捉小鸡": "lǎo yīng zhuō xiǎo jī", "跳皮筋": "tiào pí jīn", "弹玻璃珠": "dàn bō lí zhū", "拍画片": "pāi huà piàn", "踢毽子": "tī jiàn zi", "翻花绳": "fān huā shéng", "红白机": "hóng bái jī", "魂斗罗": "hún dòu luó", "超级玛丽": "chāo jí mǎ lì", "坦克大战": "tǎn kè dà zhàn", "俄罗斯方块": "é luó sī fāng kuài", "贪吃蛇": "tān chī shé", "小霸王学习机": "xiǎo bà wáng xué xí jī", "农场偷菜": "nóng chǎng tōu cài", "植物大战僵尸": "zhí wù dà zhàn jiāng shī", "开心消消乐": "kāi xīn xiāo xiāo lè", "王者荣耀": "wáng zhě róng yào", "欢乐斗地主": "huān lè dòu dì zhǔ", "连连看": "lián lián kàn", "跳一跳": "tiào yī tiào", "大富翁": "dà fù wēng", "沈腾": "shěn téng", "赵本山": "zhào běn shān", "宋丹丹": "sòng dān dān", "冯巩": "féng gǒng", "小沈阳": "xiǎo shěn yáng", "周星驰": "zhōu xīng chí", "梁朝伟": "liáng cháo wěi", "姚明": "yáo míng", "刘翔": "liú xiáng", "李娜": "lǐ nà", "郎平": "láng píng", "林丹": "lín dān", "张艺谋": "zhāng yì móu", "葛优": "gé yōu", "陈佩斯": "chén pèi sī", "黄渤": "huáng bó", "贾玲": "jiǎ líng", "倪萍": "ní píng", "董卿": "dǒng qīng", "撒贝宁": "sā bèi níng", "李咏": "lǐ yǒng", "猪八戒": "zhū bā jiè", "唐僧": "táng sēng", "沙和尚": "shā hé shàng", "嫦娥": "cháng é", "关羽": "guān yǔ", "诸葛亮": "zhū gě liàng", "曹操": "cáo cāo", "武松": "wǔ sōng", "林黛玉": "lín dài yù", "贾宝玉": "jiǎ bǎo yù", "白娘子": "bái niáng zǐ", "济公": "jì gōng", "喜羊羊": "xǐ yáng yáng", "灰太狼": "huī tài láng", "熊大": "xióng dà", "光头强": "guāng tóu qiáng", "孔子": "kǒng zi", "李白": "lǐ bái", "杜甫": "dù fǔ", "苏轼": "sū shì", "秦始皇": "qín shǐ huáng", "鲁迅": "lǔ xùn", "杨利伟": "yáng lì wěi", "怪物史莱克": "guài wù shǐ lái kè", "马里奥": "mǎ lǐ ào", "钢铁侠": "gāng tiě xiá", "达斯": "dá sī", "维达": "wéi dá", "憨豆先生": "hān dòu xiān shēng", "泰勒": "tài lēi", "斯威夫特": "sī wēi fū tè", "迈克尔": "mài kè ěr", "杰克逊": "jié kè xùn", "梅西": "méi xī", "博尔特": "bó ěr tè", "爱因斯坦": "ài yīn sī tǎn", "卓别林": "zhuó bié lín", "小猪佩奇": "xiǎo zhū pèi qí", "巴克队长": "bā kè duì zhǎng", "海底小纵队": "hǎi dǐ xiǎo zòng duì", "史蒂夫": "shǐ dì fū", "我的世界": "wǒ de shì jiè", "雪宝": "xuě bǎo", "阿黛尔": "ā dài ěr", "法瑞尔": "fǎ ruì ěr", "威廉姆斯": "wēi lián mǔ sī", "火星哥": "huǒ xīng gē", "蕾哈娜": "lěi hā nà", "酷玩乐队": "kù wán lè duì", "嘿": "hēi", "朱迪": "zhū dí", "披头士": "pī tóu shì", "波西米亚狂想曲": "bō xī mǐ yà kuáng xiǎng qǔ", "皇后乐队": "huáng hòu yuè duì", "贾斯汀": "jiǎ sī tīng", "比伯": "bǐ bó", "鸟叔": "niǎo shū", "黄老板": "huáng lǎo bǎn", "慢慢来": "màn màn lái", "水果姐": "shuǐ guǒ jiě", "碧昂丝": "bì áng sī", "共和时代": "gòng hé shí dài", "比莉": "bǐ lì", "琴": "qín", "我心永恒": "wǒ xīn yǒng héng", "席琳": "xí lín", "迪翁": "dí wēng", "夏奇拉": "xià qí lā", "后街男孩": "hòu jiē nán hái", "我们将震撼你": "wǒ men jiāng zhèn hàn nǐ", "说一只有名的卡通猫": "shuō yī zhī yǒu míng de kǎ tōng māo", "说一部皮克斯电影": "shuō yī bù pí kè sī diàn yǐng", "说一首周杰伦的歌": "shuō yī shǒu zhōu jié lún de gē", "说一样春晚上会看到的东西": "shuō yī yàng chūn wǎn shàng huì kàn dào de dōng xī", "说一只宝可梦": "shuō yī zhī bǎo kě mèng", "说一个超级英雄": "shuō yí gè chāo jí yīng xióng", "说一个": "shuō yí gè", "里的角色": "lǐ de jué sè", "说一个你小时候玩过的游戏": "shuō yí gè nǐ xiǎo shí hòu wán guò de yóu xì", "说一个提前离开聚会的理由": "shuō yí gè tí qián lí kāi jù huì de lǐ yóu", "说一种饺子馅": "shuō yī zhǒng jiǎo zi xiàn", "说一样你离不开的东西": "shuō yī yàng nǐ lí bù kāi de dōng xī", "说一个常见的狗名": "shuō yí gè cháng jiàn de gǒu míng", "说一家快餐店": "shuō yī jiā kuài cān diàn", "说一款手机游戏": "shuō yī kuǎn shǒu jī yóu xì", "说一位迪士尼公主": "shuō yī wèi dí shì ní gōng zhǔ", "说一种过年吃的食物": "shuō yī zhǒng guò nián chī de shí wù", "说一项奥运会项目": "shuō yī xiàng ào yùn huì xiàng mù", "说一样火锅里会放的东西": "shuō yī yàng huǒ guō lǐ huì fàng de dōng xī", "说一个著名地标": "shuō yí gè zhù míng dì biāo", "老友记": "lǎo yǒu jì", "说一个唐僧取经团队的成员": "shuō yí gè táng sēng qǔ jīng tuán duì de chéng yuán", "说一颗行星": "shuō yī kē xíng xīng", "说一种早餐": "shuō yī zhǒng zǎo cān", "说一种乐器": "shuō yī zhǒng yuè qì", "说一个生肖": "shuō yí gè shēng xiào", "说一个漫威英雄": "shuō yí gè màn wēi yīng xióng", "说一个桌游": "shuō yí gè zhuō yóu", "说一种红色的水果": "shuō yī zhǒng hóng sè de shuǐ guǒ", "说一位有名的歌手": "shuō yī wèi yǒu míng de gē shǒu", "哪颗行星被称为红色星球": "nǎ kē xíng xīng bèi chēng wéi hóng sè xīng qiú", "一支足球队在场上有几名球员": "yī zhī zú qiú duì zài chǎng shàng yǒu jǐ míng qiú yuán", "里的牛仔玩具叫什么": "lǐ de niú zǎi wán jù jiào shén me", "胡迪": "hú dí", "里的阿宝是什么动物": "lǐ de ā bǎo shì shén me dòng wù", "是谁唱的": "shì shuí chàng de", "里孙悟空用什么兵器": "lǐ sūn wù kōng yòng shén me bīng qì", "金箍棒": "jīn gū bàng", "一共有几个生肖": "yī gòng yǒu jǐ gè shēng xiào", "皮卡丘是什么颜色": "pí kǎ qiū shì shén me yán sè", "黄色": "huáng sè", "波特在哪个学院": "bō tè zài nǎ ge xué yuàn", "格兰芬多": "gé lán fēn duō", "澳大利亚的首都是哪里": "ào dà lì yà de shǒu dū shì nǎ lǐ", "里会爆炸的绿色怪物是什么": "lǐ huì bào zhà de lǜ sè guài wù shì shén me", "苦力怕": "kǔ lì pà", "哪个节日以月饼出名": "nǎ ge jié rì yǐ yuè bǐng chū míng", "蜘蛛有几条腿": "zhī zhū yǒu jǐ tiáo tuǐ", "哪个大洋最大": "nǎ ge dà yáng zuì dà", "太平洋": "tài píng yáng", "海底小纵队的队长是谁": "hǎi dǐ xiǎo zòng duì de duì zhǎng shì shuí", "灰太狼总想做什么": "huī tài láng zǒng xiǎng zuò shén me", "抓羊": "zhuā yáng", "奥运五环有几个环": "ào yùn wǔ huán yǒu jǐ gè huán", "俄罗斯方块来自哪个国家": "é luó sī fāng kuài lái zì nǎ ge guó jiā", "俄罗斯": "é luó sī"} };
})();
