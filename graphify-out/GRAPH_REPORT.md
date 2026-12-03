# Graph Report - Poe2Over  (2026-12-03)

## Corpus Check
- 268 files · ~369,364 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 34 file(s) not represented in the graph (top: .scss 26, (none) 5, .example 1)

## Summary
- 3194 nodes · 6650 edges · 155 communities (115 shown, 40 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 135 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2862c729`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- rrweb.min.js
- bridge.ts
- @angular/core
- CampaignComponent
- main.cjs
- PriceCheckComponent
- l
- DataService
- test-social-parsers.mjs
- models.ts
- craft.component.ts
- GuidesComponent
- LocalSocialStore
- package.json
- CraftComponent
- handleApiRequest
- applyMutation
- SocialApiService
- NeonSocialStore
- registerHotkeys
- constructor
- shell.component.ts
- price-build.ts
- s
- decl
- i18n.ts
- local-store.ts
- updater.cjs
- builds.service.ts
- config.service.ts
- MapInfoService
- router.ts
- registerIpc
- ref_node_path
- TradeClient
- PriceService
- ToolsService
- win32.cjs
- ObsServer
- check-i18n.mjs
- test-craft-engine.mjs
- RegexComponent
- price-check.component.ts
- MapsComponent
- item-lang.ts
- import-poe2db-regex.mjs
- price-data.service.ts
- SettingsComponent
- import-poe2db-craft.mjs
- oo
- EconomyComponent
- twitch-status.yml
- build
- economy.component.ts
- Material
- maps.component.ts
- generateMap
- ExiladoPriceApi
- ModRegexComponent
- map-info.service.ts
- price.service.ts
- vendor-regex.ts
- ve
- scripts
- craft-types.ts
- schematics
- qe
- with
- AlarmsComponent
- game-text.ts
- mod-regex.component.ts
- mod-regex.ts
- test-api.mjs
- guides.component.ts
- Ie
- backend/package.json
- WidgetBase
- ItemInfoComponent
- codes.ts
- import-poe2db-names.mjs
- map-regex.ts
- builds.component.ts
- compilerOptions
- import-icons.mjs
- CampaignSettingsComponent
- import-exileui-data.mjs
- import-map-mods-pt.mjs
- import-poe2db-icons.mjs
- SessionTrackerService
- MacrosComponent
- TimerService
- ClanLoansComponent
- NotesComponent
- ranking.ts
- poe-paths.cjs
- social.cjs
- Tl
- HudComponent
- GuildStashComponent
- MapTrackerService
- development
- ChannelWatcher
- getId
- regex-library.ts
- TradesComponent
- production
- CraftDataService
- QuickRegexComponent
- angular.json
- transformCrossOriginEvent
- import-ee2-anoints.mjs
- import-poe2db-quests.mjs
- .applyOnItem
- .search
- NumFieldComponent
- mod-regex.state.ts
- IntroComponent
- scene.component.ts
- dlog
- allowScripts
- game-icon.component.ts
- ObsAppViewService
- test-mod-regex.mjs
- ref_node_fs
- import-reward-names.mjs
- ClanComponent
- ClanProfileComponent
- MacroMenuComponent
- HelpDialogComponent
- options
- vercel.json
- worker.js
- Br
- initCanvasMutationObserver
- ClanCompareComponent
- ClanMembersComponent
- LogWatcher
- ShellComponent
- guia-do-exilado
- build-content.mjs
- splash.cjs
- electron
- ClanInspectComponent
- firstUnrevealed
- GuideIconsService
- PriceTipComponent
- guides-index.ts
- apply-quest-rewards.mjs
- ChannelBadgeComponent
- ClickOutsideDirective
- dependencies
- ToolsComponent
- r
- main.ts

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
- `handler()` --calls--> `handleApiRequest()`  [EXTRACTED]
  backend/api/index.ts → backend/lib/router.ts
- `handleApiRequest()` --calls--> `normalizeShortCode()`  [EXTRACTED]
  backend/lib/router.ts → backend/lib/codes.ts
- `handleApiRequest()` --calls--> `isValidShortCode()`  [EXTRACTED]
  backend/lib/router.ts → backend/lib/codes.ts

## Import Cycles
- None detected.

## Communities (155 total, 40 thin omitted)

### Community 0 - "rrweb.min.js"
Cohesion: 0.02
Nodes (86): addAction(), addEvent(), As(), async(), attachIframe(), attachLinkElement(), Ba(), backToNormal() (+78 more)

### Community 1 - "bridge.ts"
Cohesion: 0.04
Nodes (10): HudCommand, ObsStatus, PriceReply, QuickRegexItem, QuickRegexPayload, SocialDeepLink, SocialReply, SocialSessionInfo (+2 more)

### Community 2 - "@angular/core"
Cohesion: 0.08
Nodes (45): @angular/core, @angular/forms, @angular/router, CompareRow, ClanTab, TAB_IDS, COMMON_CURRENCIES, currencyLabel() (+37 more)

### Community 3 - "CampaignComponent"
Cohesion: 0.05
Nodes (10): CampaignBonus, FlatStep, GuideOptional, GuideStep, RewardItem, CampaignComponent, CampaignRewardsComponent, toggled() (+2 more)

### Community 4 - "main.cjs"
Cohesion: 0.04
Nodes (58): setLang(), { app, BrowserWindow, ipcMain, clipboard, powerMonitor, shell, dialog, screen, globalShortcut, Tray, Menu, nativeImage, protocol, net }, applyLang(), appZoom(), BASE_HUD, closeSplash(), config, createMainWindow() (+50 more)

### Community 6 - "l"
Cohesion: 0.10
Nodes (56): addShadowRoot(), al(), body(), c(), cl(), l(), o(), d() (+48 more)

### Community 7 - "DataService"
Cohesion: 0.10
Nodes (13): DataService, QuestReward, KIND_ICON, Row, INTERLUDE, KIND_WORDS, plain(), RewardKind (+5 more)

### Community 8 - "test-social-parsers.mjs"
Cohesion: 0.12
Nodes (21): areaEv, deathEv, dEn, dps, dPt, gearItem, gEv, parsed (+13 more)

### Community 9 - "models.ts"
Cohesion: 0.07
Nodes (36): rxjs, bridge, ExiladoBridge, LogWatcherService, AreaInfo, EnvInfo, GameNamesMode, GemInfo (+28 more)

### Community 10 - "craft.component.ts"
Cohesion: 0.09
Nodes (42): MatTab, ModView, OriginTab, Side, TIER_ORDER, addRandom(), alloyMaterials(), apply() (+34 more)

### Community 12 - "LocalSocialStore"
Cohesion: 0.11
Nodes (3): buildSearchText(), emptyDb(), LocalSocialStore

### Community 13 - "package.json"
Cohesion: 0.07
Nodes (39): author, description, devDependencies, @angular/build@^22.3.0, @angular/cli@^22.3.0, @angular/common@^22.3.0, @angular/compiler@^22.3.0, @angular/compiler-cli@^22.3.0 (+31 more)

### Community 15 - "handleApiRequest"
Cohesion: 0.09
Nodes (7): handleApiRequest(), HttpError, parseOrThrow(), readJsonBody(), requireClanMember(), requireUser(), SocialStore

### Community 16 - "applyMutation"
Cohesion: 0.07
Nodes (40): addMediaElements(), applyMutation(), attachDocumentToIframe(), Bi(), collectIframeAndAttachDocument(), debug(), deserializeAndPreloadCanvasEvents(), destroy() (+32 more)

### Community 18 - "NeonSocialStore"
Cohesion: 0.11
Nodes (4): normalizeShortCode(), NeonSocialStore, rangeInterval(), toIso()

### Community 19 - "registerHotkeys"
Cohesion: 0.16
Nodes (25): broadcastConfig(), cancelClipRestore(), closeMacroMenu(), closeRegexMenu(), createItemWindow(), createMacroWindow(), createPriceWindow(), createRegexWindow() (+17 more)

### Community 20 - "constructor"
Cohesion: 0.08
Nodes (37): applyAdoptedStyleSheet(), applyIncremental(), applyInput(), applyScroll(), applySelection(), applyStyleDeclaration(), applyStyleSheetMutation(), applyStyleSheetRule() (+29 more)

### Community 21 - "shell.component.ts"
Cohesion: 0.08
Nodes (13): UpdateStatus, DOCS_URL, GITHUB_URL, HelpService, WidgetSnapshot, UpdateService, HudSyncService, clock() (+5 more)

### Community 22 - "price-build.ts"
Cohesion: 0.08
Nodes (38): applyQuality(), applyRange(), ATTR, AUG_CATEGORY, AUG_CLASSES, avgRange(), baseRuneSockets(), bounds() (+30 more)

### Community 23 - "s"
Cohesion: 0.09
Nodes (36): a(), append(), Di(), E(), each(), fromLineAndColumn(), fromOffset(), get() (+28 more)

### Community 24 - "decl"
Cohesion: 0.09
Nodes (36): atrule(), beforeAfter(), block(), comment(), decl(), emptyRule(), end(), endFile() (+28 more)

### Community 25 - "i18n.ts"
Cohesion: 0.11
Nodes (16): routes, ConfigService, EN, DICTS, I18n, TPipe, PT_BR, AppConfig (+8 more)

### Community 26 - "local-store.ts"
Cohesion: 0.15
Nodes (28): LocalDbData, StoredClan, StoredCurrency, StoredGear, StoredMember, StoredUser, buildSearchText(), CharacterSummary (+20 more)

### Community 27 - "updater.cjs"
Cohesion: 0.13
Nodes (14): tr(), looksLikeItem(), openCraftOfExile(), { app }, crypto, fs, HEADERS, isNewer() (+6 more)

### Community 28 - "builds.service.ts"
Cohesion: 0.07
Nodes (12): BuildsComponent, BuildCreator, BuildEntry, BuildLink, BuildLinkType, BuildPurpose, BuildsService, BuildStatus (+4 more)

### Community 29 - "config.service.ts"
Cohesion: 0.11
Nodes (25): CONFIG_VERSION, DEFAULT_CONFIG, merge(), SEED_STRINGS, ALARM_PRESETS, CATEGORY, code(), MACROS (+17 more)

### Community 31 - "router.ts"
Cohesion: 0.11
Nodes (28): Bucket, buckets, checkRateLimit(), deepLinkHtml(), enforceRate(), escapeHtml(), getClientIp(), Req (+20 more)

### Community 32 - "registerIpc"
Cohesion: 0.11
Nodes (33): applyHudLock(), applyZoom(), createHudWindow(), createPriceTipWindow(), createWidgetWindow(), defaultHudPosition(), endPriceDrag(), evalWidgets() (+25 more)

### Community 33 - "ref_node_path"
Cohesion: 0.12
Nodes (10): fs, JsonStore, path, byId, mods, out, text, { app, BrowserWindow } (+2 more)

### Community 34 - "TradeClient"
Cohesion: 0.13
Nodes (8): ALLOWED_HOSTS, { app, net }, fs, NINJA_TYPES, path, RateGate, TradeClient, TradeError

### Community 35 - "PriceService"
Cohesion: 0.11
Nodes (4): buildSearchQuery(), Listing, PricePlan, PriceService

### Community 37 - "win32.cjs"
Cohesion: 0.12
Nodes (32): giveBackToGame(), passEscToGame(), priceTick(), stableForeground(), startPriceCheck(), startPriceWatch(), stopPriceWatch(), updateGameMissing() (+24 more)

### Community 38 - "ObsServer"
Cohesion: 0.11
Nodes (6): crypto, fs, http, ObsServer, path, pipeFile()

### Community 39 - "check-i18n.mjs"
Cohesion: 0.11
Nodes (13): bonusesEn, content, craftIndex, en, forms, guide, guideEn, itemNames (+5 more)

### Community 40 - "test-craft-engine.mjs"
Cohesion: 0.06
Nodes (27): a, alloys, bones, c, d, data, dl, ds (+19 more)

### Community 41 - "RegexComponent"
Cohesion: 0.06
Nodes (3): RegexComponent, optionAllowed(), VendorGroup

### Community 42 - "price-check.component.ts"
Cohesion: 0.14
Nodes (22): BASE_PAGES, cleanSuffix(), headerKind(), ItemMod, magicBase(), ModKind, ModOrigin, ParsedItem (+14 more)

### Community 44 - "item-lang.ts"
Cohesion: 0.13
Nodes (20): ATTR, buildDicts(), buildNameMap(), buildStatMap(), candRegex(), Entries, FLAGS, isPtItemText() (+12 more)

### Community 45 - "import-poe2db-regex.mjs"
Cohesion: 0.09
Nodes (34): ATTRS, build(), cacheDir, cards(), decimals(), ENT, implicitOf(), lines() (+26 more)

### Community 46 - "price-data.service.ts"
Cohesion: 0.10
Nodes (14): augCategoryOf(), AnointData, Augment, normalizeStat(), normalizeTrade(), OptionStat, PriceDataService, RawItemGroup (+6 more)

### Community 48 - "import-poe2db-craft.mjs"
Cohesion: 0.15
Nodes (24): bases(), build(), cacheDir, CLASSES, ENT, idOf(), imgDir, index (+16 more)

### Community 49 - "oo"
Cohesion: 0.10
Nodes (22): adoptStyleSheets(), An(), Co(), eo(), He(), Hs(), io(), It() (+14 more)

### Community 51 - "twitch-status.yml"
Cohesion: 0.09
Nodes (22): concurrency, cancel-in-progress, group, CHANNEL, REPO, TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, jobs (+14 more)

### Community 52 - "build"
Cohesion: 0.09
Nodes (23): build, appId, asarUnpack, compression, copyright, directories, electronLanguages, files (+15 more)

### Community 53 - "economy.component.ts"
Cohesion: 0.22
Nodes (5): IconsService, Fav, KINDS, Row, SortKey

### Community 54 - "Material"
Cohesion: 0.13
Nodes (6): Group, essenceType(), genericText(), CraftMod, CraftSocket, Material

### Community 55 - "maps.component.ts"
Cohesion: 0.09
Nodes (11): AtlasComponent, AtlasMap, bossLabel(), MapRun, DEFAULT_OPTS, PRESET_ICON, SearchOpts, View (+3 more)

### Community 56 - "generateMap"
Cohesion: 0.17
Nodes (22): addAnnotation(), applyPrevMaps(), clearAnnotation(), content(), css(), generate(), generateMap(), generateString() (+14 more)

### Community 57 - "ExiladoPriceApi"
Cohesion: 0.09
Nodes (3): browserFallback(), ExiladoPriceApi, write()

### Community 58 - "ModRegexComponent"
Cohesion: 0.10
Nodes (4): ModRegexComponent, RegexBase, emptySelection(), StatLine

### Community 59 - "map-info.service.ts"
Cohesion: 0.17
Nodes (17): FARM_PRESETS, RANK_COUNT, skullsOf(), STAR_COUNT, CURRENT_WAYSTONE_MODS, MAP_MOD_DEFAULT_RANKS, MAP_MOD_LABELS, MAP_MOD_TYPES (+9 more)

### Community 60 - "price.service.ts"
Cohesion: 0.16
Nodes (16): buildExchangeQuery(), BulkRow, ExchangeResult, FetchedItem, ListingRow, NinjaRef, cleanMarkup(), propLine() (+8 more)

### Community 61 - "vendor-regex.ts"
Cohesion: 0.14
Nodes (15): ALLOWED, ALLW, ARM, atLeast(), atMost(), ATTACKW, buildVendorRegex(), JEW (+7 more)

### Community 62 - "ve"
Cohesion: 0.11
Nodes (17): bs(), ci(), ea(), Fo(), Go(), Ho(), jo(), Ko() (+9 more)

### Community 63 - "scripts"
Cohesion: 0.11
Nodes (19): scripts, app, build, check:i18n, content, craft:data, dev, dist (+11 more)

### Community 64 - "craft-types.ts"
Cohesion: 0.15
Nodes (12): Step, CraftSession, MaterialInfo, Action, ApplyResult, CraftBase, CraftClassData, CraftIndex (+4 more)

### Community 65 - "schematics"
Cohesion: 0.11
Nodes (18): schematics, skipTests, skipTests, style, skipTests, skipTests, skipTests, skipTests (+10 more)

### Community 66 - "qe"
Cohesion: 0.16
Nodes (18): Ai(), ao(), at(), bo(), Ca(), Cr(), Dt(), Er() (+10 more)

### Community 67 - "with"
Cohesion: 0.11
Nodes (17): runs-on, steps, jobs, build, name, on, workflow_dispatch, permissions (+9 more)

### Community 68 - "AlarmsComponent"
Cohesion: 0.14
Nodes (3): AlarmsComponent, editorMin(), Alarm

### Community 69 - "game-text.ts"
Cohesion: 0.14
Nodes (15): ARTICLES, GAME_TERMS, GameTerm, gameTermText(), plural(), resolveGameMarkers(), ADJECTIVES, build() (+7 more)

### Community 70 - "mod-regex.component.ts"
Cohesion: 0.16
Nodes (12): buildModSearch(), ATTRS, BASE_CLASSES, RARITIES, hasMin(), ModTokens, buildGemSearches(), escapeName() (+4 more)

### Community 71 - "mod-regex.ts"
Cohesion: 0.23
Nodes (15): clean(), COMMON, dotted(), ModLang, ModSearchInput, modTokens(), numberAtLeast(), occurs() (+7 more)

### Community 72 - "test-api.mjs"
Cohesion: 0.15
Nodes (8): handler(), getStore(), port, server, store, { port }, server, store

### Community 73 - "guides.component.ts"
Cohesion: 0.14
Nodes (13): DecisionTreeComponent, CurrencyRow, GUIDE_CATEGORIES, GUIDE_LEVELS, GuideBlock, GuideCategory, GuideChapter, GuideLevel (+5 more)

### Community 74 - "Ie"
Cohesion: 0.14
Nodes (16): disableInteract(), Do(), document(), Ie(), il(), jr(), ll(), lo() (+8 more)

### Community 75 - "backend/package.json"
Cohesion: 0.07
Nodes (32): dependencies, dotenv@^16.4.7, @neondatabase/serverless@^1.0.0, zod@^3.24.2, description, devDependencies, tsx@^4.19.3, @types/node@^22.10.0 (+24 more)

### Community 76 - "WidgetBase"
Cohesion: 0.16
Nodes (5): WidgetCommand, WidgetKind, WidgetAlarmComponent, WidgetNoteComponent, WidgetBase

### Community 78 - "codes.ts"
Cohesion: 0.23
Nodes (7): CODE_ALPHABET, CODE_LENGTH, generateRecoveryCode(), generateShortCode(), generateToken(), hashSecret(), isValidShortCode()

### Community 79 - "import-poe2db-names.mjs"
Cohesion: 0.14
Nodes (8): areaData, areas, bases, CATEGORIES, classes, out, UA, uniques

### Community 80 - "map-regex.ts"
Cohesion: 0.22
Nodes (13): atLeastNum(), buildMapSearch(), buildMapTokens(), buildMapTokensPt(), COMMON, COMMON_PT, MAP_PROPS, MapLang (+5 more)

### Community 81 - "builds.component.ts"
Cohesion: 0.18
Nodes (10): ChannelStatus, ChannelService, DISCORD_URL, SUPPORT_URL, TWITCH_URL, YOUTUBE_URL, CLASS_ICON, DISCORD_PATH (+2 more)

### Community 82 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 83 - "import-icons.mjs"
Cohesion: 0.15
Nodes (10): ALLOY, jobs, KINDS, miscDir, names, outDir, queue, root (+2 more)

### Community 84 - "CampaignSettingsComponent"
Cohesion: 0.17
Nodes (3): CampaignSettingsComponent, ItemSettingsComponent, RegexSettingsComponent

### Community 85 - "import-exileui-data.mjs"
Cohesion: 0.17
Nodes (10): ACT_IDS, areas, areasRaw, ATTR, gems, gemsRaw, header, NAME_OVERRIDES (+2 more)

### Community 86 - "import-map-mods-pt.mjs"
Cohesion: 0.17
Nodes (8): data, en, file, index, OVERRIDE, pt, root, UA

### Community 87 - "import-poe2db-icons.mjs"
Cohesion: 0.18
Nodes (8): dir, extraFile, failed, have(), miscDir, root, todo, want

### Community 93 - "ranking.ts"
Cohesion: 0.25
Nodes (9): rangeCutoff(), computeRanking(), DEFAULT_WEIGHTS, RankingEntry, rawMetricValue(), survivalScore(), CompositeWeights, MemberStatsView (+1 more)

### Community 94 - "poe-paths.cjs"
Cohesion: 0.36
Nodes (7): drives(), foldersCache, fs, gameFolders(), LOG_NAMES, path, steamLibraries()

### Community 95 - "social.cjs"
Cohesion: 0.22
Nodes (5): { app, net, safeStorage }, fs, isAllowedApiUrl(), path, SocialClient

### Community 96 - "Tl"
Cohesion: 0.27
Nodes (8): Tl(), a(), g(), l(), n(), o(), s(), u()

### Community 100 - "development"
Cohesion: 0.20
Nodes (10): serve, development, buildTarget, extractLicenses, optimization, sourceMap, architect, builder (+2 more)

### Community 101 - "ChannelWatcher"
Cohesion: 0.24
Nodes (4): ChannelWatcher, clean(), { net }, STATUS_URLS

### Community 102 - "getId"
Cohesion: 0.27
Nodes (10): add(), getId(), getIds(), getIdToRemoteIdMap(), getMeta(), getRemoteId(), getRemoteIds(), getRemoteIdToIdMap() (+2 more)

### Community 103 - "regex-library.ts"
Cohesion: 0.24
Nodes (9): ATTACK_MODS, build(), entry(), LibraryEntry, LibrarySel, REGEX_LIBRARY, SPELL_MODS, weapon() (+1 more)

### Community 105 - "production"
Cohesion: 0.22
Nodes (9): build, builder, configurations, defaultConfiguration, production, budgets, buildTarget, optimization (+1 more)

### Community 108 - "angular.json"
Cohesion: 0.25
Nodes (7): cli, analytics, packageManager, newProjectRoot, projects, $schema, version

### Community 109 - "transformCrossOriginEvent"
Cohesion: 0.32
Nodes (8): getNode(), handleMessage(), patchRootIdOnNode(), replace(), replaceIdOnNode(), replaceIds(), replaceStyleIds(), transformCrossOriginEvent()

### Community 110 - "import-ee2-anoints.mjs"
Cohesion: 0.25
Nodes (6): byTag, dest, items, map, names, OILS

### Community 111 - "import-poe2db-quests.mjs"
Cohesion: 0.29
Nodes (6): en, get(), out, pt, toLines(), UA

### Community 112 - ".applyOnItem"
Cohesion: 0.28
Nodes (3): modText(), PoolGroup, CraftRow

### Community 113 - ".search"
Cohesion: 0.29
Nodes (3): rankOfSkulls(), FindMode, MapSearch

### Community 115 - "mod-regex.state.ts"
Cohesion: 0.19
Nodes (6): ModMode, RegexModData, ModKind, ModRegexState, ModSelection, RegexCategory

### Community 117 - "scene.component.ts"
Cohesion: 0.25
Nodes (3): Palette, PALETTES, SceneComponent

### Community 118 - "dlog"
Cohesion: 0.24
Nodes (15): clipboardTick(), clipboardTickInner(), detectGameLanguage(), dlog(), doShowPrice(), hideItem(), obsMirrorTick(), readClipboardText() (+7 more)

### Community 119 - "allowScripts"
Cohesion: 0.29
Nodes (7): allowScripts, electron-winstaller@5.4.0, esbuild@0.28.2, koffi@3.3.8, lmdb, msgpackr-extract, @parcel/watcher

### Community 120 - "game-icon.component.ts"
Cohesion: 0.29
Nodes (5): @angular/platform-browser@^22.3.0, @angular/platform-browser, GAME_PNG, GameIconComponent, ICONS

### Community 121 - "ObsAppViewService"
Cohesion: 0.38
Nodes (3): rrweb@^2.2.2, rrweb, ObsAppViewService

### Community 122 - "test-mod-regex.mjs"
Cohesion: 0.29
Nodes (3): allBases, dir, root

### Community 123 - "ref_node_fs"
Cohesion: 0.13
Nodes (8): BOSSES, data, file, UA, dest, file, out, data

### Community 124 - "import-reward-names.mjs"
Cohesion: 0.29
Nodes (4): data, file, names, UA

### Community 129 - "options"
Cohesion: 0.33
Nodes (6): options, assets, browser, inlineStyleLanguage, styles, tsConfig

### Community 130 - "vercel.json"
Cohesion: 0.33
Nodes (5): maxDuration, functions, api/index.ts, rewrites, $schema

### Community 131 - "worker.js"
Cohesion: 0.60
Nodes (5): fetch(), getToken(), json(), queryStatus(), token

### Community 132 - "Br"
Cohesion: 0.33
Nodes (6): appendChild(), Br(), createDocumentType(), Ii(), textContent(), write()

### Community 133 - "initCanvasMutationObserver"
Cohesion: 0.33
Nodes (6): flushPendingCanvasMutationFor(), flushPendingCanvasMutations(), initCanvasMutationObserver(), Rl(), startPendingCanvasMutationFlusher(), startRAFTimestamping()

### Community 136 - "LogWatcher"
Cohesion: 0.26
Nodes (5): BUGGED_IDS, fs, LogWatcher, parseLine(), parsePlayedMatch()

### Community 138 - "guia-do-exilado"
Cohesion: 0.40
Nodes (5): prefix, projectType, root, sourceRoot, guia-do-exilado

### Community 139 - "build-content.mjs"
Cohesion: 0.20
Nodes (10): at(), BLOCKS, BUILD_KEYS, BUILD_REQUIRED, buildContent(), CATEGORIES, CREATOR_KEYS, GUIDE_KEYS (+2 more)

### Community 140 - "splash.cjs"
Cohesion: 0.50
Nodes (4): fontBase64(), fs, path, splashHtml()

### Community 141 - "electron"
Cohesion: 0.25
Nodes (4): { contextBridge, ipcRenderer }, electron@^45.5.0, electron, child

### Community 143 - "firstUnrevealed"
Cohesion: 0.40
Nodes (3): firstUnrevealed(), pickWeighted(), revealOptions()

### Community 147 - "apply-quest-rewards.mjs"
Cohesion: 0.33
Nodes (4): file, guide, MAIN, OPTIONAL

### Community 150 - "dependencies"
Cohesion: 0.40
Nodes (5): dependencies, @fontsource/source-sans-3@^5.3.1, koffi@^3.3.8, @fontsource/source-sans-3, koffi

## Knowledge Gaps
- **40 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `I18n` connect `i18n.ts` to `@angular/core`, `mod-regex.component.ts`, `DataService`, `models.ts`, `craft.component.ts`, `guides.component.ts`, `price-check.component.ts`, `price.service.ts`, `builds.component.ts`, `economy.component.ts`, `shell.component.ts`, `maps.component.ts`, `builds.service.ts`, `config.service.ts`, `ve`?**
  _High betweenness centrality (0.288) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `constructor()` (e.g. with `c()` and `E()`) actually correct?**
  _`constructor()` has 11 INFERRED edges - model-reasoned connections that need verification._
- **Should `rrweb.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.017420283268954024 - nodes in this community are weakly interconnected._
- **Why does `qo()` connect `ve` to `rrweb.min.js`?**
  _High betweenness centrality (0.144) - this node is a cross-community bridge._
- **Are the 30 inferred relationships involving `handleApiRequest()` (e.g. with `.addLoanPayment()` and `.addStashItem()`) actually correct?**
  _`handleApiRequest()` has 30 INFERRED edges - model-reasoned connections that need verification._
- **Should `bridge.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03571428571428571 - nodes in this community are weakly interconnected._
- **Why does `@angular/core` connect `@angular/core` to `DataService`, `models.ts`, `craft.component.ts`, `package.json`, `shell.component.ts`, `i18n.ts`, `main.ts`, `builds.service.ts`, `config.service.ts`, `price-check.component.ts`, `item-lang.ts`, `price-data.service.ts`, `economy.component.ts`, `maps.component.ts`, `map-info.service.ts`, `price.service.ts`, `craft-types.ts`, `mod-regex.component.ts`, `guides.component.ts`, `WidgetBase`, `builds.component.ts`, `mod-regex.state.ts`, `scene.component.ts`, `game-icon.component.ts`?**
  _High betweenness centrality (0.143) - this node is a cross-community bridge._