/* ============================================================
   🔍 搜尋課程（「學生上課狀況」分頁）
   用關鍵字找「哪位學生、哪一天上過」。只讀 stdDb，不寫任何雲端資料。
   繁簡一起找：比對前把兩邊的字都換成同一種寫法（下面的對照表），畫面上顯示的還是你原本打的字。
============================================================ */

/* 繁→簡（含台灣常見異體字）對照表：兩個字一組「原字、比對用的字」。
   由 OpenCC（https://github.com/BYVoid/OpenCC，Apache License 2.0）的字表整理而成，另加少數搜尋用的補充。 */
const STD_SEARCH_PAIRS = '丟丢並并乾干亂乱亙亘亞亚佇伫佈布佔占併并來来侖仑侶侣侷局俁俣係系俔伣俠侠俬私倀伥倆俩倉仓個个們们倖幸倫伦偉伟偑㐽側侧偵侦偽伪傌㐷傑杰傖伧傘伞備备傢家傭佣傯偬傳传傴伛債债傷伤傾倾僂偻僅仅僉佥僑侨僕仆僞伪僥侥僨偾僱雇價价儀仪儂侬億亿儈侩儉俭儐傧儔俦儕侪儘尽償偿優优儲储儷俪儸㑩儺傩儻傥儼俨兇凶兌兑兒儿兗兖內内兩两冊册冑胄冪幂凈净凍冻凜凛凱凯別别刪删剄刭則则剋克剎刹剛刚剝剥剮剐剴剀創创剷铲劃划劄札劇剧劉刘劊刽劌刿劍剑劑剂勁劲動动務务勛勋勝胜勞劳勢势勩勚勱劢勳勋勵励勸劝勻匀匭匦匯汇匱匮區区協协卹恤卻却厙厍厤历厭厌厲厉厴厣參参叢丛吒咤吳吴吶呐呂吕咼呙員员唄呗唸念問问啓启啞哑啟启啢唡喎㖞喚唤喪丧喫吃喬乔單单喲哟嗆呛嗇啬嗊唝嗎吗嗚呜嗩唢嗶哔嘆叹嘍喽嘓啯嘔呕嘖啧嘗尝嘜唛嘩哗嘮唠嘯啸嘰叽嘵哓嘸呒嘽啴噁恶噓嘘噚㖊噠哒噥哝噦哕噯嗳噲哙噴喷噸吨噹当嚀咛嚇吓嚌哜嚐尝嚕噜嚙啮嚥咽嚦呖嚨咙嚮向嚲亸嚳喾嚴严嚶嘤囀啭囁嗫囂嚣囅冁囈呓囉啰囌苏囑嘱囪囱圇囵國国圍围園园圓圆圖图團团埡垭埰采執执堅坚堊垩堝埚堯尧報报場场塊块塋茔塏垲塒埘塗涂塚冢塢坞塤埙塵尘塹堑墊垫墜坠墮堕墳坟墾垦壇坛壎埙壓压壘垒壙圹壚垆壞坏壟垄壢坜壩坝壯壮壺壶壼壸壽寿夠够夢梦夥伙夾夹奐奂奧奥奩奁奪夺奮奋奼姹妝妆妳你姍姗姦奸娛娱婁娄婦妇婭娅媧娲媯妫媰㛀媼媪媽妈嫋袅嫗妪嫵妩嫺娴嫻娴嫿婳嬀妫嬃媭嬈娆嬋婵嬌娇嬙嫱嬡嫒嬤嬷嬪嫔嬰婴嬸婶孃娘孋㛤孌娈孫孙學学孿孪宮宫寀采寢寝實实寧宁審审寫写寬宽寵宠寶宝將将專专尋寻對对導导尷尴屆届屍尸屜屉屢屡層层屨屦屬属岡冈峯峰峴岘島岛峽峡崍崃崑昆崗岗崙仑崢峥嵐岚嵾㟥嶁嵝嶄崭嶇岖嶔嵚嶗崂嶠峤嶢峣嶧峄嶨峃嶮崄嶸嵘嶺岭嶼屿嶽岳巋岿巒峦巔巅巖岩巰巯巹卺帥帅師师帳帐帶带幀帧幃帏幓㡎幗帼幘帻幟帜幣币幫帮幬帱幹干幺么幾几庫库廁厕廂厢廄厩廈厦廎庼廕荫廚厨廝厮廟庙廠厂廡庑廢废廣广廩廪廬庐廳厅弒弑弔吊弳弪張张強强彆别彈弹彌弥彎弯彔录彙汇彥彦彫雕彿佛後后徑径從从徠徕復复徵征徹彻恆恒恥耻悅悦悵怅悶闷悽凄惡恶惱恼惲恽惻恻愛爱愜惬愨悫愴怆愷恺愾忾慄栗態态慍愠慘惨慚惭慟恸慣惯慪怄慫怂慮虑慳悭慶庆慺㥪慼戚慾欲憂忧憊惫憐怜憑凭憒愦憖慭憚惮憤愤憫悯憮怃憲宪憶忆懇恳應应懌怿懍懔懞蒙懟怼懣懑懤㤽懨恹懲惩懶懒懷怀懸悬懺忏懼惧懾慑戀恋戇戆戔戋戧戗戩戬戰战戲戏戶户扞捍拋抛拚拼挩捝挾挟捨舍捫扪捱挨捲卷掃扫掄抡掗挜掙挣掛挂採采揀拣揚扬換换揮挥揯搄損损搖摇搗捣搧扇搵揾搶抢摑掴摜掼摟搂摯挚摳抠摶抟摺折摻掺撈捞撏挦撐撑撓挠撝㧑撟挢撣掸撥拨撫抚撲扑撳揿撻挞撾挝撿捡擁拥擄掳擇择擊击擋挡擔担據据擠挤擣捣擬拟擯摈擰拧擱搁擲掷擴扩擷撷擺摆擻擞擼撸擽㧰擾扰攄摅攆撵攏拢攔拦攖撄攙搀攛撺攜携攝摄攢攒攣挛攤摊攪搅攬揽敓敚敗败敘叙敵敌數数斂敛斃毙斕斓斬斩斷断於于旂旗昇升時时晉晋晝昼暈晕暉晖暘旸暢畅暫暂曄晔曆历曇昙曉晓曏向曖暧曠旷曨昽曬晒書书會会朧胧朮术東东枴拐柵栅柺拐桿杆梔栀條条梟枭梲棁棄弃棖枨棗枣棟栋棡㭎棧栈棲栖棶梾椏桠椲㭏楊杨楓枫楨桢業业極极榦干榪杩榮荣榿桤構构槍枪槓杠槤梿槧椠槨椁槮椮槳桨槶椢槼椝樁桩樂乐樅枞樑梁樓楼標标樞枢樣样樧榝樸朴樹树樺桦樿椫橈桡橋桥機机橢椭橫横檁檩檉柽檐簷檔档檜桧檟槚檢检檣樯檮梼檯台檳槟檸柠檻槛櫃柜櫓橹櫚榈櫛栉櫝椟櫞橼櫟栎櫥橱櫧槠櫨栌櫪枥櫫橥櫬榇櫱蘖櫳栊櫸榉櫻樱欄栏權权欏椤欒栾欖榄欞棂欽钦歎叹歐欧歟欤歡欢歲岁歷历歸归歿殁殘残殞殒殤殇殫殚殭僵殮殓殯殡殰㱩殲歼殺杀殼壳毀毁毆殴毿毵氂牦氈毡氌氇氣气氫氢氬氩氳氲氾泛汎泛汙污決决沒没沖冲況况泝溯洩泄洶汹浹浃涇泾涗涚涼凉淒凄淚泪淥渌淨净淩凌淪沦淵渊淶涞淺浅渙涣減减渢沨渦涡測测渾浑湊凑湞浈湧涌湯汤溈沩準准溝沟溫温溮浉溳涢溼湿滄沧滅灭滌涤滎荥滬沪滯滞滲渗滷卤滸浒滻浐滾滚滿满漁渔漊溇漚沤漢汉漣涟漬渍漲涨漵溆漸渐漿浆潁颍潑泼潔洁潙沩潚㴋潛潜潤润潨潀潯浔潰溃潷滗潿涠澀涩澆浇澇涝澐沄澗涧澠渑澤泽澦滪澩泶澮浍澱淀濁浊濃浓濄㳡濕湿濘泞濛蒙濜浕濟济濤涛濧㳔濫滥濰潍濱滨濺溅濼泺濾滤瀅滢瀆渎瀇㲿瀉泻瀋沈瀏浏瀕濒瀘泸瀝沥瀟潇瀠潆瀦潴瀧泷瀨濑瀰弥瀲潋瀾澜灃沣灄滠灑洒灕漓灘滩灝灏灡㳕灣湾灤滦灩滟災灾為为烏乌烴烃無无煉炼煒炜煙烟煢茕煥焕煩烦煬炀熅煴熒荧熗炝熱热熲颎熾炽燁烨燈灯燉炖燒烧燙烫燜焖營营燦灿燬毁燭烛燴烩燻熏燼烬燾焘爍烁爐炉爛烂爭争爲为爺爷爾尔牀床牆墙牘牍牴抵牽牵犖荦犛牦犢犊犧牺狀状狹狭狽狈猙狰猶犹猻狲獃呆獄狱獅狮獎奖獨独獪狯獫猃獮狝獰狞獲获獵猎獷犷獸兽獺獭獻献獼猕玀猡現现琱雕琺珐琿珲瑋玮瑒玚瑣琐瑤瑶瑩莹瑪玛瑲玱璉琏璡琎璣玑璦瑷璫珰璯㻅環环璵玙璸瑸璽玺璿璇瓊琼瓏珑瓔璎瓚瓒甌瓯甕瓮產产甯宁畝亩畢毕畫画異异當当疇畴疊叠痙痉痠酸痹痺痾疴瘋疯瘍疡瘓痪瘞瘗瘡疮瘧疟瘲疭瘺瘘療疗癆痨癇痫癉瘅癒愈癘疠癟瘪癡痴癢痒癤疖癥症癩癞癬癣癭瘿癮瘾癰痈癱瘫癲癫發发皁皂皚皑皰疱皸皲皺皱盃杯盜盗盞盏盡尽監监盤盘盧卢盪荡眥眦眾众睏困睜睁睞睐睾睪瞜䁖瞞瞒瞭了瞶瞆瞼睑矇蒙矓眬矚瞩矯矫硃朱硜硁硤硖硨砗硯砚碕埼碩硕碭砀確确碼码磑硙磚砖磠硵磣碜磧碛磯矶磽硗磾䃅礄硚礎础礙碍礦矿礪砺礫砾礬矾礱砻祇只祕秘祿禄禍祸禎祯禕祎禡祃禦御禪禅禮礼禰祢禱祷禿秃秈籼稅税稈秆稜棱稟禀種种稱称穀谷穇䅟穌稣積积穎颖穠秾穡穑穢秽穩稳穫获穭穞窩窝窪洼窮穷窯窑窵窎窶窭窺窥竄窜竅窍竇窦竈灶竊窃競竞筆笔筍笋筧笕筴䇲箇个箋笺箏筝節节範范築筑篋箧篔筼篠筿篤笃篩筛篳筚簀箦簍篓簑蓑簞箪簡简簣篑簫箫簹筜簽签簾帘籃篮籌筹籔䉤籙箓籛篯籜箨籟籁籠笼籤签籩笾籪簖籬篱籮箩籲吁粵粤糉粽糝糁糞粪糧粮糰团糲粝糴籴糶粜糾纠紀纪紂纣約约紅红紆纡紇纥紈纨紉纫紋纹納纳紐纽紓纾純纯紕纰紖纼紗纱紘纮紙纸級级紛纷紜纭紝纴紡纺紬䌷紮扎細细紱绂紲绁紳绅紵纻紹绍紺绀紼绋紿绐絀绌終终絃弦組组絅䌹絆绊絎绗結结絕绝絛绦絞绞絡络絢绚給给絨绒絰绖統统絲丝絳绛絹绢綁绑綃绡綆绠綈绨綌绤綏绥綑捆經经綜综綞缍綠绿綢绸綣绻綫线綬绶維维綯绹綰绾綱纲網网綴缀綵彩綸纶綹绺綺绮綻绽綽绰綾绫綿绵緄绲緇缁緊紧緋绯緒绪緗缃緘缄緙缂線线緝缉緞缎締缔緡缗緣缘緦缌編编緩缓緬缅緯纬緱缑緲缈練练緶缏緹缇緻致縈萦縉缙縊缢縋缒縐绉縑缣縕缊縗缞縛缚縝缜縞缟縟缛縣县縫缝縭缡縮缩縱纵縲缧縳䌸縴纤縵缦縶絷縷缕縹缥總总績绩繃绷繅缫繆缪繒缯織织繕缮繚缭繞绕繡绣繢缋繩绳繪绘繫系繭茧繮缰繯缳繰缲繳缴繸䍁繹绎繼继繽缤繾缱纇颣纈缬纊纩續续纍累纏缠纓缨纔才纖纤纘缵纜缆缽钵罃䓨罈坛罌罂罰罚罵骂罷罢羅罗羆罴羈羁羋芈羣群羥羟羨羡義义羶膻習习翫玩翬翚翹翘翽翙耬耧聖圣聞闻聯联聰聪聲声聳耸聵聩聶聂職职聹聍聽听聾聋肅肃脅胁脈脉脛胫脣唇脩修脫脱脹胀腎肾腡脶腦脑腫肿腳脚腸肠膃腽膕腘膚肤膞䏝膠胶膩腻膽胆膾脍膿脓臉脸臍脐臏膑臘腊臚胪臟脏臠脔臢臜臥卧臨临臺台與与興兴舉举舊旧舖铺艙舱艤舣艦舰艫舻艱艰艷艳芻刍苧苎茲兹荊荆莊庄莖茎莢荚莧苋華华菴庵菸烟萇苌萊莱萬万萴荝萵莴葉叶葒荭著着葦苇葯药葷荤蒐搜蒔莳蒞莅蒼苍蓀荪蓆席蓋盖蓮莲蓯苁蓴莼蓽荜蔔卜蔘参蔞蒌蔣蒋蔥葱蔦茑蔭荫蔿蒍蕁荨蕆蒇蕎荞蕓芸蕕莸蕘荛蕢蒉蕩荡蕪芜蕭萧蕷蓣薀蕰薈荟薊蓟薌芗薑姜薔蔷薘荙薟莶薦荐薩萨薳䓕薴苎薵䓓薹苔薺荠藉借藍蓝藎荩藝艺藥药藪薮藭䓖藶苈藹蔼藺蔺蘀萚蘄蕲蘆芦蘇苏蘊蕴蘋苹蘚藓蘞蔹蘢茏蘭兰蘺蓠蘿萝虆蔂處处虛虚虜虏號号虧亏虯虬蛺蛱蛻蜕蜆蚬蝕蚀蝟猬蝦虾蝨虱蝸蜗螄蛳螞蚂螢萤螮䗖螻蝼螿螀蟄蛰蟈蝈蟣虮蟬蝉蟯蛲蟲虫蟶蛏蟻蚁蠁蚃蠅蝇蠆虿蠍蝎蠐蛴蠑蝾蠔蚝蠟蜡蠣蛎蠨蟏蠱蛊蠶蚕蠻蛮衆众衊蔑術术衕同衚胡衛卫衝冲袞衮袷夹裊袅裏里補补裝装裡里製制複复褌裈褘袆褲裤褳裢褸褛褻亵襉裥襏袯襖袄襝裣襠裆襤褴襪袜襬摆襯衬襲袭襴襕覆复覈核見见規规覓觅視视覘觇覡觋覦觎親亲覬觊覯觏覲觐覷觑覺觉覽览覿觌觀观觴觞觶觯觸触訂订訃讣計计訊讯訌讧討讨訐讦訒讱訓训訕讪訖讫託托記记訛讹訝讶訟讼訢䜣訣诀訥讷訪访設设許许訴诉訶诃診诊註注証证詁诂詆诋詎讵詐诈詒诒詔诏評评詖诐詗诇詘诎詛诅詞词詠咏詡诩詢询詣诣試试詩诗詫诧詬诟詭诡詮诠詰诘話话該该詳详詵诜詼诙詿诖誄诔誅诛誆诓誇夸誌志認认誑诳誒诶誕诞誘诱誚诮語语誠诚誡诫誣诬誤误誥诰誦诵誨诲說说説说誰谁課课誶谇誹诽誼谊誾訚調调諂谄諄谆談谈諉诿請请諍诤諏诹諑诼諒谅論论諗谂諛谀諜谍諝谞諞谝諡谥諢诨諤谔諦谛諧谐諫谏諭谕諮咨諱讳諳谙諶谌諷讽諸诸諺谚諼谖諾诺謀谋謁谒謂谓謄誊謅诌謊谎謎谜謐谧謔谑謖谡謗谤謙谦謚谥講讲謝谢謠谣謨谟謫谪謬谬謳讴謹谨謾谩譁哗證证譎谲譏讥譖谮識识譙谯譚谭譜谱譟噪譫谵譭毁譯译議议譴谴護护譸诪譽誉譾谫讀读讅谉變变讋詟讌䜩讎雠讒谗讓让讕谰讖谶讚赞讜谠讞谳谿溪豈岂豎竖豐丰豔艳豬猪豶豮貍狸貓猫貙䝙貝贝貞贞負负財财貢贡貧贫貨货販贩貪贪貫贯責责貯贮貰贳貲赀貳贰貴贵貶贬買买貸贷貺贶費费貼贴貽贻貿贸賀贺賁贲賂赂賃赁賄贿賅赅資资賈贾賊贼賑赈賒赊賓宾賕赇賙赒賚赉賜赐賞赏賠赔賡赓賢贤賣卖賤贱賦赋賧赕質质賬账賭赌賰䞐賴赖賵赗賺赚賻赙購购賽赛賾赜贄贽贅赘贇赟贈赠贊赞贍赡贏赢贐赆贓赃贔赑贖赎贗赝贛赣赬赪趕赶趙赵趨趋趲趱跡迹踐践踰逾踴踊蹌跄蹕跸蹟迹蹠跖蹣蹒蹤踪蹺跷躂跶躉趸躊踌躋跻躍跃躎䟢躑踯躒跞躓踬躕蹰躚跹躡蹑躥蹿躦躜躪躏軀躯車车軋轧軌轨軍军軑轪軒轩軔轫軛轭軟软軫轸軸轴軹轵軺轺軻轲軼轶軾轼較较輅辂輇辁輈辀載载輊轾輒辄輓挽輔辅輕轻輛辆輜辎輝辉輞辋輟辍輥辊輦辇輩辈輪轮輬辌輯辑輳辏輸输輻辐輾辗輿舆轀辒轂毂轄辖轅辕轆辘轉转轍辙轎轿轔辚轟轰轡辔轢轹轤轳辦办辭辞辮辫辯辩農农迴回逕径這这連连週周進进遊游運运過过達达違违遙遥遜逊遞递遠远適适遲迟遶绕遷迁選选遺遗遼辽邁迈還还邇迩邊边邏逻邐逦郟郏郵邮鄆郓鄉乡鄒邹鄔邬鄖郧鄧邓鄭郑鄰邻鄲郸鄴邺鄶郐鄺邝酇酂酈郦醃腌醜丑醞酝醟蒏醣糖醫医醬酱醱酦釀酿釁衅釃酾釅酽釋释釐厘釓钆釔钇釕钌釗钊釘钉釙钋針针釣钓釤钐釦扣釧钏釩钒釵钗釷钍釹钕鈀钯鈁钫鈃钘鈄钭鈅钥鈉钠鈍钝鈐钤鈑钣鈒钑鈔钞鈕钮鈞钧鈣钙鈥钬鈦钛鈧钪鈮铌鈰铈鈳钶鈴铃鈷钴鈸钹鈹铍鈺钰鈽钸鈾铀鈿钿鉀钾鉅巨鉆钻鉈铊鉉铉鉋铇鉍铋鉑铂鉗钳鉚铆鉛铅鉞钺鉢钵鉤钩鉦钲鉬钼鉭钽鉶铏鉸铰鉺铒鉻铬鉿铪銀银銃铳銅铜銍铚銑铣銓铨銖铢銘铭銚铫銛铦銜衔銠铑銣铷銥铱銦铟銨铵銩铥銪铕銫铯銬铐銳锐銷销銻锑銼锉鋁铝鋃锒鋅锌鋇钡鋌铤鋏铗鋒锋鋙铻鋝锊鋟锓鋤锄鋦锔鋨锇鋩铓鋪铺鋮铖鋯锆鋰锂鋱铽鋸锯鋼钢錁锞錄录錆锖錈锩錏铔錐锥錒锕錕锟錘锤錙锱錚铮錛锛錟锬錠锭錡锜錢钱錦锦錨锚錩锠錫锡錮锢錯错錳锰錶表錸铼錼镎鍆钔鍇锴鍊炼鍋锅鍍镀鍔锷鍘铡鍚钖鍛锻鍠锽鍤锸鍥锲鍬锹鍰锾鍵键鍶锶鍺锗鍼针鍾钟鎂镁鎊镑鎌镰鎔镕鎖锁鎘镉鎚锤鎛镈鎡镃鎢钨鎣蓥鎦镏鎧铠鎩铩鎪锼鎬镐鎮镇鎰镒鎲镋鎳镍鎵镓鏃镞鏇旋鏈链鏌镆鏍镙鏐镠鏑镝鏗铿鏘锵鏜镗鏝镘鏞镛鏟铲鏡镜鏢镖鏤镂鏨錾鏵铧鏷镤鏹镪鏺䥽鏽锈鐃铙鐋铴鐐镣鐒铹鐓镦鐔镡鐘钟鐙镫鐠镨鐨镄鐫镌鐮镰鐲镯鐳镭鐵铁鐶镮鐸铎鐺铛鐿镱鑄铸鑊镬鑌镔鑑鉴鑒鉴鑕锧鑞镴鑠铄鑣镳鑭镧鑰钥鑱镵鑲镶鑷镊鑼锣鑽钻鑾銮鑿凿钁镢钂镋長长門门閂闩閃闪閆闫閈闬閉闭開开閌闶閎闳閏闰閑闲閒闲間间閔闵閘闸閡阂閣阁閤合閥阀閨闺閩闽閫阃閬阆閭闾閱阅閶阊閹阉閻阎閼阏閽阍閾阈閿阌闃阒闆板闇暗闈闱闊阔闋阕闌阑闍阇闐阗闒阘闓闿闔阖闕阙闖闯關关闞阚闠阓闡阐闢辟闤阛闥闼陘陉陝陕陞升陣阵陰阴陳陈陸陆陽阳隉陧隊队階阶隕陨際际隨随險险隱隐隴陇隸隶隻只雋隽雖虽雙双雛雏雜杂雞鸡離离難难雲云電电霑沾霢霡霧雾霽霁靂雳靄霭靆叇靈灵靉叆靚靓靜静靦腼靨靥鞏巩鞝绱鞦秋韁缰韃鞑韆千韉鞯韋韦韌韧韍韨韓韩韙韪韜韬韝鞲韞韫韻韵響响頁页頂顶頃顷項项順顺頇顸須须頊顼頌颂頎颀頏颃預预頑顽頒颁頓顿頗颇領领頜颌頡颉頤颐頦颏頭头頰颊頲颋頷颔頸颈頹颓頻频顆颗題题額额顎颚顏颜顒颙顓颛願愿顙颡顛颠類类顢颟顥颢顧顾顫颤顯显顰颦顱颅顳颞顴颧風风颭飐颮飑颯飒颱台颳刮颶飓颸飔颺飏颻飖颼飕飀飗飄飘飆飙飛飞飢饥飣饤飥饦飩饨飪饪飫饫飭饬飯饭飲饮飴饴飼饲飽饱飾饰餃饺餅饼餈糍餉饷養养餌饵餑饽餒馁餓饿餕馂餖饾餘余餚肴餛馄餞饯餡馅館馆餬糊餱糇餳饧餵喂餺馎餼饩餾馏餿馊饁馌饃馍饅馒饈馐饉馑饋馈饌馔饑饥饒饶饗飨饜餍饞馋馬马馭驭馮冯馱驮馳驰馴驯馹驲駁驳駐驻駑驽駒驹駔驵駕驾駘骀駙驸駛驶駝驼駟驷駢骈駭骇駰骃駱骆駸骎駿骏騁骋騂骍騅骓騍骒騎骑騏骐騖骛騙骗騤骙騧䯄騫骞騭骘騮骝騰腾騶驺騷骚騸骟騾骡驀蓦驁骜驂骖驃骠驄骢驅驱驊骅驌骕驍骁驏骣驕骄驗验驚惊驛驿驟骤驢驴驤骧驥骥驦骦驪骊驫骉骯肮髏髅髒脏體体髕髌髖髋髮发鬆松鬍胡鬚须鬢鬓鬥斗鬧闹鬨哄鬩阋鬮阄鬱郁魎魉魘魇魚鱼魛鱽魨鲀魯鲁魴鲂魷鱿魺鲄鮎鲇鮐鲐鮑鲍鮒鲋鮓鲊鮚鲒鮞鲕鮦鲖鮪鲔鮫鲛鮭鲑鮮鲜鮶鲪鯀鲧鯁鲠鯇鲩鯉鲤鯊鲨鯔鲻鯕鲯鯖鲭鯗鲞鯛鲷鯡鲱鯢鲵鯤鲲鯧鲳鯨鲸鯪鲮鯫鲰鯰鲶鯷鳀鯽鲫鰆䲠鰈鲽鰉鳇鰍鳅鰒鳆鰓鳃鰜鳒鰣鲥鰥鳏鰨鳎鰩鳐鰭鳍鰱鲢鰲鳌鰳鳓鰷鲦鰹鲣鰻鳗鰼鳛鰾鳔鱈鳕鱉鳖鱒鳟鱔鳝鱖鳜鱗鳞鱘鲟鱟鲎鱠鲙鱣鳣鱧鳢鱨鲿鱭鲚鱷鳄鱸鲈鱺鲡鳥鸟鳧凫鳩鸠鳲鸤鳳凤鳴鸣鳶鸢鴆鸩鴇鸨鴉鸦鴒鸰鴕鸵鴛鸳鴝鸲鴞鸮鴟鸱鴣鸪鴦鸯鴨鸭鴯鸸鴰鸹鴷䴕鴻鸿鴿鸽鵁䴔鵂鸺鵃鸼鵑鹃鵒鹆鵓鹁鵜鹈鵝鹅鵠鹄鵡鹉鵪鹌鵬鹏鵯鹎鵰雕鵲鹊鵷鹓鶄䴖鶇鸫鶉鹑鶊鹒鶖鹙鶘鹕鶚鹗鶡鹖鶩鹜鶪䴗鶬鸧鶯莺鶲鹟鶴鹤鶹鹠鶺鹡鶻鹘鶼鹣鶿鹚鷁鹢鷂鹞鷊鹝鷓鹧鷖鹥鷗鸥鷙鸷鷚鹨鷥鸶鷦鹪鷫鹔鷯鹩鷲鹫鷳鹇鷴鹇鷸鹬鷹鹰鷺鹭鷽鸴鸂㶉鸇鹯鸏鹲鸕鸬鸚鹦鸛鹳鸝鹂鸞鸾鹵卤鹹咸鹺鹾鹼碱鹽盐麗丽麥麦麩麸麪面麴曲麵面麼么黃黄黌黉點点黨党黲黪黴霉黶黡黷黩黽黾黿鼋鼉鼍鼕冬鼴鼹齊齐齋斋齎赍齏齑齒齿齔龀齕龁齗龂齙龅齜龇齟龃齠龆齡龄齣出齦龈齧啮齪龊齬龉齲龋齶腭齷龌龍龙龐庞龑䶮龔龚龕龛龜龟';
const STD_SEARCH_MAP = (() => {
    const m = new Map(), a = Array.from(STD_SEARCH_PAIRS);
    for(let i = 0; i + 1 < a.length; i += 2) m.set(a[i], a[i + 1]);
    return m;
})();

const STD_SEARCH_FIELDS = [['progress', '課程進度'], ['homework', '作業'], ['next', '下次進度'], ['status', '上課狀況']];
const STD_SEARCH_PREF_KEY = 'stdSearchOpts';

/* 換成比對用的寫法。text＝換好的字串；from[i]／to[i]＝第 i 個位置在原文的起點、終點（標色用） */
function stdSearchNorm(str){
    let text = '', pos = 0;
    const from = [], to = [];
    for(const ch of String(str == null ? '' : str)){
        let out = '';
        for(const c of ch.normalize('NFKC').toLowerCase()) out += STD_SEARCH_MAP.get(c) || c;
        for(let k = 0; k < out.length; k++){ from.push(pos); to.push(pos + ch.length); }
        text += out;
        pos += ch.length;
    }
    return { text, from, to };
}

/* 空格（含全形空格）分開的每個詞；重複的只算一次 */
function stdSearchTerms(query){
    const t = stdSearchNorm(query).text.split(/\s+/).filter(Boolean);
    return t.filter((x, i) => t.indexOf(x) === i);
}

/* 原文裡所有符合的範圍 [起, 終]，重疊的合併 */
function stdSearchRanges(str, terms){
    const n = stdSearchNorm(str), found = [];
    terms.forEach(t => {
        for(let i = n.text.indexOf(t); i >= 0; i = n.text.indexOf(t, i + 1)) found.push([n.from[i], n.to[i + t.length - 1]]);
    });
    found.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out = [];
    found.forEach(r => {
        const last = out[out.length - 1];
        if(last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else out.push(r.slice());
    });
    return out;
}

/* 太長的內容只留第一個符合處前後，符合的字標色；回傳可以直接放進畫面的 HTML */
function stdSearchSnippet(str, terms){
    const s = String(str == null ? '' : str);
    const ranges = stdSearchRanges(s, terms);
    let a = 0, b = s.length;
    if(s.length > 120){
        const first = ranges.length ? ranges[0] : [0, 0];
        a = Math.max(0, first[0] - 40);
        b = Math.min(s.length, Math.max(first[1] + 70, a + 110));
        if(a > 0 && /[\uDC00-\uDFFF]/.test(s[a])) a--;
        if(b < s.length && /[\uDC00-\uDFFF]/.test(s[b])) b++;
    }
    let html = a > 0 ? '…' : '', p = a;
    ranges.forEach(r => {
        const x = Math.max(r[0], a), y = Math.min(r[1], b);
        if(x >= y) return;
        html += escapeHtml(s.slice(p, x)) + '<mark>' + escapeHtml(s.slice(x, y)) + '</mark>';
        p = y;
    });
    return html + escapeHtml(s.slice(p, b)) + (b < s.length ? '…' : '');
}

/* 找出符合的課。一堂課要「每個詞」都出現在勾選的欄位裡（可以分散在不同欄位）。
   opts：{ fields:['progress', ...], archived:true/false }
   回傳依「最近一次上過」由新到舊排的學生：{ id, name, archived, taught, upcoming, last, lessons:[…新到舊] } */
function stdSearchRun(db, terms, opts){
    if(!terms.length || !opts.fields.length) return [];
    const today = stdLocalIso(new Date());
    const out = [];
    Object.keys(db || {}).forEach(id => {
        const st = db[id] || {};
        if(st.isArchived && !opts.archived) return;
        const classes = st.classes || [];
        const dates = stdClassDates(classes);
        const lessons = [];
        classes.forEach((c, index) => {
            if(!c) return;
            const norms = opts.fields.map(f => ({ f, t: stdSearchNorm(c[f]).text }));
            if(!terms.every(t => norms.some(n => n.t.indexOf(t) >= 0))) return;
            const iso = dates[index] || '';
            const future = iso ? (iso > today || (iso === today && stdIsFutureTime(c.time))) : false;
            const hits = norms.filter(n => terms.some(t => n.t.indexOf(t) >= 0)).map(n => ({ field: n.f, text: String(c[n.f]) }));
            lessons.push({ index, iso, time: String(c.time || '').trim(), future, pending: !!c.pending, hits });
        });
        if(!lessons.length) return;
        lessons.sort((a, b) => a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : b.index - a.index);
        const done = lessons.filter(l => !l.future);
        const dated = done.find(l => l.iso);
        out.push({
            id, name: (st.basic && st.basic.name) || '未命名學生', archived: !!st.isArchived,
            taught: done.length, upcoming: lessons.length - done.length, last: dated ? dated.iso : '', lessons
        });
    });
    out.sort((a, b) => a.last < b.last ? 1 : a.last > b.last ? -1 : stdCompareStudentNames(a.name, b.name));
    return out;
}

/* ---------- 畫面 ---------- */
let stdSearchOpen = {};      // 學生id → 展開／收合（換關鍵字就重來）
let stdSearchLastKey = '';
let stdSearchTimer = null;
let stdSearchPrefsLoaded = false;

function stdSearchReadOpts(){
    const fields = Array.from(document.querySelectorAll('#stdSearchCard input[data-field]')).filter(x => x.checked).map(x => x.dataset.field);
    const old = document.getElementById('stdSearchOld');
    return { fields, archived: document.getElementById('stdSearchArchived').checked, old: !!(old && old.checked) };
}

/* 勾選的範圍記在這台裝置（讀寫失敗就用預設：只找課程進度） */
function stdSearchLoadPrefs(){
    let p = null;
    try { p = JSON.parse(localStorage.getItem(STD_SEARCH_PREF_KEY) || 'null'); } catch(e){}
    if(!p || !Array.isArray(p.fields)) return;
    document.querySelectorAll('#stdSearchCard input[data-field]').forEach(x => { x.checked = p.fields.indexOf(x.dataset.field) >= 0; });
    document.getElementById('stdSearchArchived').checked = !!p.archived;
    const old = document.getElementById('stdSearchOld');
    if(old) old.checked = !!p.old;
}
function stdSearchOptsChanged(){
    try { localStorage.setItem(STD_SEARCH_PREF_KEY, JSON.stringify(stdSearchReadOpts())); } catch(e){}
    stdSearchRender();
}
function stdSearchOnInput(ev){
    if(ev && ev.isComposing) return;   // 注音／拼音還在選字就先不找
    clearTimeout(stdSearchTimer);
    stdSearchTimer = setTimeout(stdSearchRender, 150);
}

function stdShowSearch(){
    stdCurrentView = 'search';
    stdCurrentId = null;

    document.getElementById('stdBtnViewActive').className = '';
    document.getElementById('stdBtnViewArchived').className = '';
    document.getElementById('stdBtnNotes').className = '';
    document.getElementById('stdBtnSearch').className = 'primary';

    ['stdBtnAddStudent', 'stdBtnArchiveStudent', 'stdBtnRestoreStudent', 'stdBtnPermDeleteStudent', 'stdStudentSelectWrap',
     'stdBasicInfoCard', 'stdClassRecordCard', 'stdEmptyHint', 'stdNotesCard'].forEach(i => {
        const el = document.getElementById(i);
        if(el) el.style.display = 'none';
    });
    if(typeof stdOldHide === 'function') stdOldHide();
    document.getElementById('stdSearchCard').style.display = '';
    if(!stdSearchPrefsLoaded){ stdSearchPrefsLoaded = true; stdSearchLoadPrefs(); }
    stdSearchRender();
    const input = document.getElementById('stdSearchInput');
    if(!input.value) input.focus();
}

/* 切到別的檢視時收起搜尋（關鍵字和結果留著，下次按「搜尋課程」還在） */
function stdSearchHide(){
    const card = document.getElementById('stdSearchCard');
    if(card) card.style.display = 'none';
    const btn = document.getElementById('stdBtnSearch');
    if(btn) btn.className = '';
}

/* 雲端資料更新時，搜尋畫面開著就重找一次 */
function stdSearchRefresh(){
    if(stdCurrentView === 'search') stdSearchRender();
}

function stdSearchDateText(l){
    if(!l.iso) return l.time || '（未填日期）';
    return l.iso.replace(/-/g, '/');
}

function stdSearchRender(){
    const sum = document.getElementById('stdSearchSummary');
    const box = document.getElementById('stdSearchResults');
    if(!sum || !box) return;
    const terms = stdSearchTerms(document.getElementById('stdSearchInput').value);
    const opts = stdSearchReadOpts();
    const key = terms.join(' ');
    if(key !== stdSearchLastKey){ stdSearchOpen = {}; stdSearchLastKey = key; }
    let msg = '';
    if(!stdCloudLoaded) msg = '資料載入中…';
    else if(!terms.length) msg = '輸入關鍵字，就會列出上過的學生和日期。繁體、簡體會一起找。';
    else if(!opts.fields.length) msg = '請至少勾一個「找哪裡」。';
    if(msg){ sum.textContent = msg; box.innerHTML = ''; return; }

    const res = stdSearchRun(stdDb, terms, opts);
    const total = res.reduce((n, s) => n + s.taught, 0);
    const upcoming = res.reduce((n, s) => n + s.upcoming, 0);
    // 舊資料（另外存的以前紀錄）：勾了才讀
    let oldRes = [], oldNote = '';
    if(opts.old && typeof stdOldListen === 'function'){
        stdOldListen();
        if(stdOld.status === 'ready'){
            oldRes = stdOldSearch(stdOld.students, terms, opts.fields);
            if(!stdOld.students.length) oldNote = '（還沒有上傳舊資料）';
        } else oldNote = stdOld.status === 'error' ? '（⚠ 舊資料讀不到）' : '（舊資料載入中…）';
    }
    const oldTotal = oldRes.reduce((n, s) => n + s.lessons.length, 0);
    const found = [];
    if(res.length) found.push('找到 ' + res.length + ' 位學生、' + total + ' 堂上過的課' + (upcoming ? '（另有 ' + upcoming + ' 堂尚未上）' : ''));
    if(oldRes.length) found.push('舊資料 ' + oldRes.length + ' 位、' + oldTotal + ' 堂');
    sum.textContent = (found.length ? found.join('；') : '沒有找到。可以多勾幾個「找哪裡」，或勾「包含無緣的學生」「包含舊資料」。') + oldNote;
    const label = {};
    STD_SEARCH_FIELDS.forEach(f => { label[f[0]] = f[1]; });
    const hitsHtml = hits => '<div class="hits">' + hits.map(h => '<div><b>' + label[h.field] + '</b>' + stdSearchSnippet(h.text, terms) + '</div>').join('') + '</div>';
    const groupHtml = (key, open, name, tag, meta, rows) =>
        '<div class="std-search-group' + (open ? ' open' : '') + '">' +
        '<div class="std-search-head" role="button" tabindex="0" aria-expanded="' + open + '" data-id="' + escapeHtml(key) + '">' +
        '<span class="chev">' + (open ? '▾' : '▸') + '</span><span class="name">' + escapeHtml(name) + '</span>' +
        (tag ? '<span class="tag">' + tag + '</span>' : '') +
        '<span class="meta">' + escapeHtml(meta) + '</span></div>' + (open ? rows() : '') + '</div>';
    const isOpen = (key, first) => (key in stdSearchOpen) ? stdSearchOpen[key] : first;
    box.innerHTML = res.map((s, n) => {
        const meta = [s.taught + ' 堂'];
        if(s.upcoming) meta.push('尚未上 ' + s.upcoming + ' 堂');
        if(s.last) meta.push('最近一次 ' + s.last.replace(/-/g, '/'));
        return groupHtml(s.id, isOpen(s.id, n === 0), s.name, s.archived ? '無緣' : '', meta.join('　'), () => s.lessons.map(l => '<div class="std-search-row">' +
            '<div class="date">' + escapeHtml(stdSearchDateText(l)) +
            (l.future ? '<span class="tag future">尚未上</span>' : '') + (l.pending ? '<span class="tag pend">待確認</span>' : '') + '</div>' +
            hitsHtml(l.hits) +
            '<button type="button" class="go" data-id="' + escapeHtml(s.id) + '" data-idx="' + l.index + '">看這堂</button>' +
            '</div>').join(''));
    }).join('') + oldRes.map((s, n) => {
        const key = 'old:' + s.si;
        return groupHtml(key, isOpen(key, !res.length && n === 0), s.name, '舊資料', s.lessons.length + ' 堂', () => s.lessons.map(l => '<div class="std-search-row">' +
            '<div class="date">' + escapeHtml(l.time || '（未填日期）') + '</div>' +
            hitsHtml(l.hits) +
            '<button type="button" class="go" data-old="' + s.si + '" data-idx="' + l.index + '">看這堂</button>' +
            '</div>').join(''));
    }).join('');
}

function stdSearchClick(ev){
    const go = ev.target.closest('button.go');
    if(go){
        if(go.dataset.old !== undefined) stdOldGo(Number(go.dataset.old), Number(go.dataset.idx));
        else stdSearchGo(go.dataset.id, Number(go.dataset.idx));
        return;
    }
    const head = ev.target.closest('.std-search-head');
    if(head){
        stdSearchOpen[head.dataset.id] = head.getAttribute('aria-expanded') !== 'true';
        stdSearchRender();
    }
}
function stdSearchKeydown(ev){
    if((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('std-search-head')){
        ev.preventDefault();
        const id = ev.target.dataset.id;
        stdSearchClick(ev);
        const again = Array.from(document.querySelectorAll('#stdSearchResults .std-search-head')).find(h => h.dataset.id === id);
        if(again) again.focus();
    }
}

/* 「看這堂」：切到那位學生，捲到那一堂並框起來幾秒 */
let stdSearchFlash = null;   // { id, index }
function stdSearchGo(id, index){
    const st = stdDb[id];
    if(!st || !(st.classes || [])[index]) { stdSearchRender(); return; }
    stdToggleView(st.isArchived ? 'archived' : 'active');
    stdSearchFlash = { id, index };
    stdSelectStudent(id);
    stdCardSetOpen(index, true);   // 手機版：那一堂直接展開（展開的列即使很舊也會顯示出來）
    stdCardAutoScroll = false;     // 不要自動捲到最近一堂
    stdRenderClasses();
    // 等分頁本身的自動捲動（捲到最下面）做完，再捲到這一堂
    setTimeout(() => {
        const el = Array.from(document.querySelectorAll('#stdClassRecordCard [data-idx="' + index + '"]')).find(x => x.offsetParent !== null);
        if(el) el.scrollIntoView({ block: 'center' });
    }, 150);
    const mine = stdSearchFlash;
    setTimeout(() => {
        if(stdSearchFlash !== mine) return;
        stdSearchFlash = null;
        document.querySelectorAll('#stdClassRecordCard .std-search-hit').forEach(x => x.classList.remove('std-search-hit'));
    }, 4000);
}
function stdSearchIsHit(index){
    return !!(stdSearchFlash && stdSearchFlash.id === stdCurrentId && stdSearchFlash.index === index);
}
