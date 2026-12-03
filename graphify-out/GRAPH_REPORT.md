# Graph Report - Poe2Over  (2026-12-03)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 3193 nodes · 6650 edges · 154 communities (110 shown, 44 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 135 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `9eb08ffb`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74
- Community 75
- Community 76
- Community 77
- Community 78
- Community 79
- Community 80
- Community 81
- Community 82
- Community 83
- Community 84
- Community 85
- Community 86
- Community 87
- Community 88
- Community 89
- Community 90
- Community 91
- Community 92
- Community 93
- Community 94
- Community 95
- Community 96
- Community 97
- Community 98
- Community 99
- Community 100
- Community 101
- Community 102
- Community 103
- Community 104
- Community 105
- Community 106
- Community 107
- Community 108
- Community 109
- Community 110
- Community 111
- Community 112
- Community 113
- Community 114
- Community 115
- Community 116
- Community 117
- Community 118
- Community 119
- Community 120
- Community 121
- Community 122
- Community 123
- Community 124
- Community 125
- Community 126
- Community 127
- Community 128
- Community 129
- Community 130
- Community 131
- Community 132
- Community 133
- Community 134
- Community 135
- Community 136
- Community 137
- Community 138
- Community 139
- Community 140
- Community 141
- Community 142
- Community 143
- Community 144
- Community 145
- Community 146
- Community 148
- Community 149
- Community 150
- Community 151
- Community 152

## God Nodes (most connected - your core abstractions)
1. `@angular/core` - 83 edges
2. `CraftComponent` - 72 edges
3. `constructor()` - 60 edges
4. `PriceCheckComponent` - 59 edges
5. `handleApiRequest()` - 50 edges
6. `LocalSocialStore` - 48 edges
7. `SocialApiService` - 47 edges
8. `NeonSocialStore` - 45 edges
9. `registerIpc()` - 45 edges
10. `TPipe` - 42 edges

## Surprising Connections (you probably didn't know these)
- `server` --calls--> `handleApiRequest()`  [EXTRACTED]
  backend/scripts/dev-server.mjs → backend/lib/router.ts
- `server` --calls--> `handleApiRequest()`  [EXTRACTED]
  backend/scripts/test-api.mjs → backend/lib/router.ts
- `typescript@^5.8.2` --declares--> `typescript`  [EXTRACTED]
  backend/package.json → package.json
- `LocalSocialStore` --implements--> `SocialStore`  [EXTRACTED]
  backend/lib/local-store.ts → backend/lib/types.ts
- `getStore()` --calls--> `LocalSocialStore`  [EXTRACTED]
  backend/lib/store-factory.ts → backend/lib/local-store.ts

## Import Cycles
- None detected.

## Communities (154 total, 44 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.02
Nodes (86): addAction(), addEvent(), As(), async(), attachIframe(), attachLinkElement(), Ba(), backToNormal() (+78 more)

### Community 1 - "Community 1"
Cohesion: 0.03
Nodes (30): ExiladoBridge, HudCommand, PriceReply, QuickRegexItem, QuickRegexPayload, SocialDeepLink, SocialReply, SocialSessionInfo (+22 more)

### Community 2 - "Community 2"
Cohesion: 0.11
Nodes (27): @angular/core, @angular/forms, @angular/router, EN, DICTS, TPipe, PT_BR, CompareRow (+19 more)

### Community 3 - "Community 3"
Cohesion: 0.05
Nodes (10): CampaignBonus, FlatStep, GuideOptional, GuideStep, RewardItem, CampaignComponent, CampaignRewardsComponent, toggled() (+2 more)

### Community 4 - "Community 4"
Cohesion: 0.05
Nodes (54): { app, BrowserWindow, ipcMain, clipboard, powerMonitor, shell, dialog, screen, globalShortcut, Tray, Menu, nativeImage, protocol, net }, appZoom(), BASE_HUD, closeSplash(), config, createMainWindow(), createTray(), dispatchDeepLink() (+46 more)

### Community 5 - "Community 5"
Cohesion: 0.05
Nodes (5): ItemFilterState, ListedOption, NumFilter, StatFilter, PriceCheckComponent

### Community 6 - "Community 6"
Cohesion: 0.10
Nodes (56): addShadowRoot(), al(), body(), c(), cl(), l(), o(), d() (+48 more)

### Community 7 - "Community 7"
Cohesion: 0.06
Nodes (23): App, appConfig, routes, DataService, swapGameTerms(), AreaInfo, GemInfo, GuideFile (+15 more)

### Community 8 - "Community 8"
Cohesion: 0.06
Nodes (25): BUGGED_IDS, fs, LogWatcher, parseLine(), parsePlayedMatch(), areaEv, deathEv, dEn (+17 more)

### Community 9 - "Community 9"
Cohesion: 0.07
Nodes (25): ALARM_PRESETS, I18n, LogWatcherService, LevelState, UiLang, View, HudSyncService, LevelService (+17 more)

### Community 10 - "Community 10"
Cohesion: 0.08
Nodes (43): MatTab, ModView, OriginTab, Side, TIER_ORDER, addRandom(), alloyMaterials(), apply() (+35 more)

### Community 11 - "Community 11"
Cohesion: 0.05
Nodes (12): CurrencyRow, Guide, GUIDE_CATEGORIES, GUIDE_LEVELS, GuideBlock, GuideCategory, GuideChapter, GuideLevel (+4 more)

### Community 12 - "Community 12"
Cohesion: 0.11
Nodes (3): buildSearchText(), emptyDb(), LocalSocialStore

### Community 13 - "Community 13"
Cohesion: 0.06
Nodes (42): author, dependencies, @fontsource/source-sans-3@^5.3.1, koffi@^3.3.8, description, devDependencies, @angular/build@^22.3.0, @angular/cli@^22.3.0 (+34 more)

### Community 15 - "Community 15"
Cohesion: 0.09
Nodes (7): handleApiRequest(), HttpError, parseOrThrow(), readJsonBody(), requireClanMember(), requireUser(), SocialStore

### Community 16 - "Community 16"
Cohesion: 0.07
Nodes (40): addMediaElements(), applyMutation(), attachDocumentToIframe(), Bi(), collectIframeAndAttachDocument(), debug(), deserializeAndPreloadCanvasEvents(), destroy() (+32 more)

### Community 18 - "Community 18"
Cohesion: 0.11
Nodes (4): normalizeShortCode(), NeonSocialStore, rangeInterval(), toIso()

### Community 19 - "Community 19"
Cohesion: 0.13
Nodes (37): broadcastConfig(), cancelClipRestore(), clipboardTick(), clipboardTickInner(), closeMacroMenu(), closeRegexMenu(), createItemWindow(), createMacroWindow() (+29 more)

### Community 20 - "Community 20"
Cohesion: 0.08
Nodes (37): applyAdoptedStyleSheet(), applyIncremental(), applyInput(), applyScroll(), applySelection(), applyStyleDeclaration(), applyStyleSheetMutation(), applyStyleSheetRule() (+29 more)

### Community 21 - "Community 21"
Cohesion: 0.08
Nodes (18): ChannelStatus, UpdateStatus, ChannelService, DISCORD_URL, DOCS_URL, GITHUB_URL, SUPPORT_URL, TWITCH_URL (+10 more)

### Community 22 - "Community 22"
Cohesion: 0.09
Nodes (34): applyQuality(), applyRange(), ATTR, AUG_CATEGORY, AUG_CLASSES, avgRange(), baseRuneSockets(), bounds() (+26 more)

### Community 23 - "Community 23"
Cohesion: 0.09
Nodes (36): a(), append(), Di(), E(), each(), fromLineAndColumn(), fromOffset(), get() (+28 more)

### Community 24 - "Community 24"
Cohesion: 0.09
Nodes (36): atrule(), beforeAfter(), block(), comment(), decl(), emptyRule(), end(), endFile() (+28 more)

### Community 25 - "Community 25"
Cohesion: 0.10
Nodes (27): buildGearSnapshot(), GearSlotDef, LocalTrackerState, SOCIAL_API_URL, CharacterSummary, ClanInfo, ClanInvite, ClanLoanPayment (+19 more)

### Community 26 - "Community 26"
Cohesion: 0.15
Nodes (28): LocalDbData, StoredClan, StoredCurrency, StoredGear, StoredMember, StoredUser, buildSearchText(), CharacterSummary (+20 more)

### Community 27 - "Community 27"
Cohesion: 0.08
Nodes (20): setLang(), tr(), applyLang(), looksLikeItem(), openCraftOfExile(), { contextBridge, ipcRenderer }, { app }, crypto (+12 more)

### Community 28 - "Community 28"
Cohesion: 0.07
Nodes (12): BuildsComponent, BuildCreator, BuildEntry, BuildLink, BuildLinkType, BuildPurpose, BuildsService, BuildStatus (+4 more)

### Community 29 - "Community 29"
Cohesion: 0.12
Nodes (21): rxjs, ObsStatus, CONFIG_VERSION, ConfigService, DEFAULT_CONFIG, merge(), SEED_STRINGS, CATEGORY (+13 more)

### Community 31 - "Community 31"
Cohesion: 0.11
Nodes (28): Bucket, buckets, checkRateLimit(), deepLinkHtml(), enforceRate(), escapeHtml(), getClientIp(), Req (+20 more)

### Community 32 - "Community 32"
Cohesion: 0.12
Nodes (31): applyHudLock(), applyZoom(), createHudWindow(), createPriceTipWindow(), createWidgetWindow(), defaultHudPosition(), evalWidgets(), exportsDir() (+23 more)

### Community 33 - "Community 33"
Cohesion: 0.07
Nodes (18): fs, JsonStore, path, file, guide, MAIN, OPTIONAL, dest (+10 more)

### Community 34 - "Community 34"
Cohesion: 0.13
Nodes (8): ALLOWED_HOSTS, { app, net }, fs, NINJA_TYPES, path, RateGate, TradeClient, TradeError

### Community 35 - "Community 35"
Cohesion: 0.12
Nodes (3): Listing, PricePlan, PriceService

### Community 37 - "Community 37"
Cohesion: 0.13
Nodes (29): giveBackToGame(), passEscToGame(), stableForeground(), startPriceCheck(), updateGameMissing(), copyItemForPrice(), elevCache, exeCache (+21 more)

### Community 38 - "Community 38"
Cohesion: 0.11
Nodes (6): crypto, fs, http, ObsServer, path, pipeFile()

### Community 39 - "Community 39"
Cohesion: 0.07
Nodes (23): at(), BLOCKS, BUILD_KEYS, BUILD_REQUIRED, buildContent(), CATEGORIES, CREATOR_KEYS, GUIDE_KEYS (+15 more)

### Community 40 - "Community 40"
Cohesion: 0.07
Nodes (26): a, alloys, bones, c, d, data, dl, ds (+18 more)

### Community 42 - "Community 42"
Cohesion: 0.13
Nodes (24): BASE_PAGES, cleanSuffix(), headerKind(), ItemMod, magicBase(), ModKind, ModOrigin, ModPart (+16 more)

### Community 44 - "Community 44"
Cohesion: 0.13
Nodes (20): ATTR, buildDicts(), buildNameMap(), buildStatMap(), candRegex(), Entries, FLAGS, isPtItemText() (+12 more)

### Community 45 - "Community 45"
Cohesion: 0.13
Nodes (23): ATTRS, build(), cacheDir, cards(), decimals(), ENT, implicitOf(), lines() (+15 more)

### Community 46 - "Community 46"
Cohesion: 0.10
Nodes (14): augCategoryOf(), AnointData, Augment, normalizeStat(), normalizeTrade(), OptionStat, PriceDataService, RawItemGroup (+6 more)

### Community 48 - "Community 48"
Cohesion: 0.15
Nodes (24): bases(), build(), cacheDir, CLASSES, ENT, idOf(), imgDir, index (+16 more)

### Community 49 - "Community 49"
Cohesion: 0.10
Nodes (22): adoptStyleSheets(), An(), Co(), eo(), He(), Hs(), io(), It() (+14 more)

### Community 51 - "Community 51"
Cohesion: 0.09
Nodes (22): concurrency, cancel-in-progress, group, CHANNEL, REPO, TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, jobs (+14 more)

### Community 52 - "Community 52"
Cohesion: 0.09
Nodes (23): build, appId, asarUnpack, compression, copyright, directories, electronLanguages, files (+15 more)

### Community 53 - "Community 53"
Cohesion: 0.10
Nodes (10): bridge, IconsService, Fav, KINDS, Row, SortKey, DecisionTreeComponent, Saved (+2 more)

### Community 54 - "Community 54"
Cohesion: 0.13
Nodes (6): Group, essenceType(), genericText(), CraftMod, CraftSocket, Material

### Community 55 - "Community 55"
Cohesion: 0.12
Nodes (10): AtlasComponent, AtlasMap, bossLabel(), MapRun, DEFAULT_OPTS, PRESET_ICON, SearchOpts, View (+2 more)

### Community 56 - "Community 56"
Cohesion: 0.17
Nodes (22): addAnnotation(), applyPrevMaps(), clearAnnotation(), content(), css(), generate(), generateMap(), generateString() (+14 more)

### Community 57 - "Community 57"
Cohesion: 0.09
Nodes (3): browserFallback(), ExiladoPriceApi, write()

### Community 59 - "Community 59"
Cohesion: 0.17
Nodes (17): FARM_PRESETS, RANK_COUNT, skullsOf(), STAR_COUNT, CURRENT_WAYSTONE_MODS, MAP_MOD_DEFAULT_RANKS, MAP_MOD_LABELS, MAP_MOD_TYPES (+9 more)

### Community 60 - "Community 60"
Cohesion: 0.15
Nodes (17): buildExchangeQuery(), buildSearchQuery(), BulkRow, ExchangeResult, FetchedItem, ListingRow, NinjaRef, cleanMarkup() (+9 more)

### Community 61 - "Community 61"
Cohesion: 0.12
Nodes (17): ALLOWED, ALLW, ARM, atLeast(), atMost(), ATTACKW, buildVendorRegex(), JEW (+9 more)

### Community 62 - "Community 62"
Cohesion: 0.11
Nodes (17): bs(), ci(), ea(), Fo(), Go(), Ho(), jo(), Ko() (+9 more)

### Community 63 - "Community 63"
Cohesion: 0.11
Nodes (19): scripts, app, build, check:i18n, content, craft:data, dev, dist (+11 more)

### Community 64 - "Community 64"
Cohesion: 0.14
Nodes (12): Step, CraftSession, MaterialInfo, Action, ApplyResult, CraftBase, CraftClassData, CraftIndex (+4 more)

### Community 65 - "Community 65"
Cohesion: 0.11
Nodes (18): schematics, skipTests, skipTests, style, skipTests, skipTests, skipTests, skipTests (+10 more)

### Community 66 - "Community 66"
Cohesion: 0.16
Nodes (18): Ai(), ao(), at(), bo(), Ca(), Cr(), Dt(), Er() (+10 more)

### Community 67 - "Community 67"
Cohesion: 0.11
Nodes (17): runs-on, steps, jobs, build, name, on, workflow_dispatch, permissions (+9 more)

### Community 68 - "Community 68"
Cohesion: 0.14
Nodes (3): AlarmsComponent, editorMin(), Alarm

### Community 69 - "Community 69"
Cohesion: 0.15
Nodes (14): ARTICLES, GAME_TERMS, GameTerm, gameTermText(), plural(), resolveGameMarkers(), ADJECTIVES, build() (+6 more)

### Community 70 - "Community 70"
Cohesion: 0.18
Nodes (13): SavedString, ATTRS, BASE_CLASSES, RARITIES, ModMode, ModKind, ModSelection, RegexCategory (+5 more)

### Community 71 - "Community 71"
Cohesion: 0.21
Nodes (16): clean(), COMMON, dotted(), hasMin(), ModLang, ModSearchInput, modTokens(), numberAtLeast() (+8 more)

### Community 72 - "Community 72"
Cohesion: 0.15
Nodes (8): handler(), getStore(), port, server, store, { port }, server, store

### Community 73 - "Community 73"
Cohesion: 0.16
Nodes (15): description, devDependencies, tsx@^4.19.3, @types/node@^22.10.0, typescript@^5.8.2, @vercel/node@^5.1.0, name, private (+7 more)

### Community 74 - "Community 74"
Cohesion: 0.14
Nodes (16): disableInteract(), Do(), document(), Ie(), il(), jr(), ll(), lo() (+8 more)

### Community 75 - "Community 75"
Cohesion: 0.14
Nodes (13): dependencies, dotenv@^16.4.7, @neondatabase/serverless@^1.0.0, zod@^3.24.2, dbUrl, __dirname, rawSql, schemaPath (+5 more)

### Community 76 - "Community 76"
Cohesion: 0.14
Nodes (3): WidgetAlarmComponent, WidgetNoteComponent, WidgetBase

### Community 78 - "Community 78"
Cohesion: 0.23
Nodes (7): CODE_ALPHABET, CODE_LENGTH, generateRecoveryCode(), generateShortCode(), generateToken(), hashSecret(), isValidShortCode()

### Community 79 - "Community 79"
Cohesion: 0.14
Nodes (8): areaData, areas, bases, CATEGORIES, classes, out, UA, uniques

### Community 80 - "Community 80"
Cohesion: 0.22
Nodes (13): atLeastNum(), buildMapSearch(), buildMapTokens(), buildMapTokensPt(), COMMON, COMMON_PT, MAP_PROPS, MapLang (+5 more)

### Community 82 - "Community 82"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 83 - "Community 83"
Cohesion: 0.15
Nodes (10): ALLOY, jobs, KINDS, miscDir, names, outDir, queue, root (+2 more)

### Community 84 - "Community 84"
Cohesion: 0.17
Nodes (3): CampaignSettingsComponent, ItemSettingsComponent, RegexSettingsComponent

### Community 85 - "Community 85"
Cohesion: 0.17
Nodes (10): ACT_IDS, areas, areasRaw, ATTR, gems, gemsRaw, header, NAME_OVERRIDES (+2 more)

### Community 86 - "Community 86"
Cohesion: 0.17
Nodes (8): data, en, file, index, OVERRIDE, pt, root, UA

### Community 87 - "Community 87"
Cohesion: 0.18
Nodes (8): dir, extraFile, failed, have(), miscDir, root, todo, want

### Community 88 - "Community 88"
Cohesion: 0.26
Nodes (11): cacheDir, classData(), EXTRA, load(), maxOf(), MISSING, POERE_CLASSES, rows() (+3 more)

### Community 93 - "Community 93"
Cohesion: 0.25
Nodes (9): rangeCutoff(), computeRanking(), DEFAULT_WEIGHTS, RankingEntry, rawMetricValue(), survivalScore(), CompositeWeights, MemberStatsView (+1 more)

### Community 94 - "Community 94"
Cohesion: 0.27
Nodes (10): resolveLogFile(), startWatcher(), drives(), findClientLogs(), foldersCache, fs, gameFolders(), LOG_NAMES (+2 more)

### Community 95 - "Community 95"
Cohesion: 0.22
Nodes (5): { app, net, safeStorage }, fs, isAllowedApiUrl(), path, SocialClient

### Community 96 - "Community 96"
Cohesion: 0.27
Nodes (8): Tl(), a(), g(), l(), n(), o(), s(), u()

### Community 100 - "Community 100"
Cohesion: 0.20
Nodes (10): serve, development, buildTarget, extractLicenses, optimization, sourceMap, architect, builder (+2 more)

### Community 101 - "Community 101"
Cohesion: 0.24
Nodes (4): ChannelWatcher, clean(), { net }, STATUS_URLS

### Community 102 - "Community 102"
Cohesion: 0.27
Nodes (10): add(), getId(), getIds(), getIdToRemoteIdMap(), getMeta(), getRemoteId(), getRemoteIds(), getRemoteIdToIdMap() (+2 more)

### Community 103 - "Community 103"
Cohesion: 0.24
Nodes (9): ATTACK_MODS, build(), entry(), LibraryEntry, LibrarySel, REGEX_LIBRARY, SPELL_MODS, weapon() (+1 more)

### Community 105 - "Community 105"
Cohesion: 0.22
Nodes (9): build, builder, configurations, defaultConfiguration, production, budgets, buildTarget, optimization (+1 more)

### Community 108 - "Community 108"
Cohesion: 0.25
Nodes (7): cli, analytics, packageManager, newProjectRoot, projects, $schema, version

### Community 109 - "Community 109"
Cohesion: 0.32
Nodes (8): getNode(), handleMessage(), patchRootIdOnNode(), replace(), replaceIdOnNode(), replaceIds(), replaceStyleIds(), transformCrossOriginEvent()

### Community 110 - "Community 110"
Cohesion: 0.25
Nodes (6): byTag, dest, items, map, names, OILS

### Community 111 - "Community 111"
Cohesion: 0.29
Nodes (6): en, get(), out, pt, toLines(), UA

### Community 112 - "Community 112"
Cohesion: 0.29
Nodes (3): modText(), PoolGroup, CraftRow

### Community 113 - "Community 113"
Cohesion: 0.29
Nodes (3): rankOfSkulls(), FindMode, MapSearch

### Community 117 - "Community 117"
Cohesion: 0.25
Nodes (3): Palette, PALETTES, SceneComponent

### Community 118 - "Community 118"
Cohesion: 0.38
Nodes (7): doShowPrice(), endPriceDrag(), hidePrice(), hidePriceTip(), priceTick(), startPriceWatch(), stopPriceWatch()

### Community 119 - "Community 119"
Cohesion: 0.29
Nodes (7): allowScripts, electron-winstaller@5.4.0, esbuild@0.28.2, koffi@3.3.8, lmdb, msgpackr-extract, @parcel/watcher

### Community 120 - "Community 120"
Cohesion: 0.29
Nodes (5): @angular/platform-browser@^22.3.0, @angular/platform-browser, GAME_PNG, GameIconComponent, ICONS

### Community 121 - "Community 121"
Cohesion: 0.38
Nodes (3): rrweb@^2.2.2, rrweb, ObsAppViewService

### Community 122 - "Community 122"
Cohesion: 0.29
Nodes (3): allBases, dir, root

### Community 123 - "Community 123"
Cohesion: 0.29
Nodes (4): BOSSES, data, file, UA

### Community 124 - "Community 124"
Cohesion: 0.29
Nodes (4): data, file, names, UA

### Community 129 - "Community 129"
Cohesion: 0.33
Nodes (6): options, assets, browser, inlineStyleLanguage, styles, tsConfig

### Community 130 - "Community 130"
Cohesion: 0.33
Nodes (5): maxDuration, functions, api/index.ts, rewrites, $schema

### Community 131 - "Community 131"
Cohesion: 0.60
Nodes (5): fetch(), getToken(), json(), queryStatus(), token

### Community 132 - "Community 132"
Cohesion: 0.33
Nodes (6): appendChild(), Br(), createDocumentType(), Ii(), textContent(), write()

### Community 133 - "Community 133"
Cohesion: 0.33
Nodes (6): flushPendingCanvasMutationFor(), flushPendingCanvasMutations(), initCanvasMutationObserver(), Rl(), startPendingCanvasMutationFlusher(), startRAFTimestamping()

### Community 138 - "Community 138"
Cohesion: 0.40
Nodes (5): prefix, projectType, root, sourceRoot, guia-do-exilado

### Community 139 - "Community 139"
Cohesion: 0.40
Nodes (5): scripts, dev, migrate, test, typecheck

### Community 140 - "Community 140"
Cohesion: 0.50
Nodes (4): fontBase64(), fs, path, splashHtml()

### Community 141 - "Community 141"
Cohesion: 0.40
Nodes (3): fresh(), buildModSearch(), ModTokens

## Knowledge Gaps
- **44 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `I18n` connect `Community 9` to `Community 2`, `Community 70`, `Community 7`, `Community 10`, `Community 42`, `Community 60`, `Community 53`, `Community 21`, `Community 55`, `Community 28`, `Community 29`, `Community 62`?**
  _High betweenness centrality (0.300) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `constructor()` (e.g. with `c()` and `E()`) actually correct?**
  _`constructor()` has 11 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.017420283268954024 - nodes in this community are weakly interconnected._
- **Why does `@angular/core` connect `Community 2` to `Community 1`, `Community 7`, `Community 9`, `Community 10`, `Community 13`, `Community 21`, `Community 25`, `Community 28`, `Community 29`, `Community 42`, `Community 44`, `Community 46`, `Community 53`, `Community 55`, `Community 59`, `Community 60`, `Community 64`, `Community 70`, `Community 117`, `Community 120`?**
  _High betweenness centrality (0.179) - this node is a cross-community bridge._
- **Are the 30 inferred relationships involving `handleApiRequest()` (e.g. with `.addLoanPayment()` and `.addStashItem()`) actually correct?**
  _`handleApiRequest()` has 30 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.033106134371957155 - nodes in this community are weakly interconnected._
- **Why does `qo()` connect `Community 62` to `Community 0`?**
  _High betweenness centrality (0.149) - this node is a cross-community bridge._