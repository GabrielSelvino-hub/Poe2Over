# Graph Report - Poe2Over  (2026-12-05)

## Corpus Check
- 285 files · ~403,271 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 34 file(s) not represented in the graph (top: .scss 26, (none) 5, .example 1)

## Summary
- 3544 nodes · 7436 edges · 161 communities (116 shown, 45 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 157 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `97c80d71`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- rrweb.min.js
- bridge.ts
- app.config.ts
- CampaignComponent
- main.cjs
- PriceCheckComponent
- l
- game-icon.component.ts
- test-social-parsers.mjs
- data.service.ts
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
- updater.cjs
- price-build.ts
- s
- decl
- loot-filters-panel.component.ts
- local-store.ts
- @angular/core
- builds.service.ts
- CampaignSettingsComponent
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
- social-api.service.ts
- SettingsComponent
- import-poe2db-craft.mjs
- oo
- EconomyComponent
- twitch-status.yml
- build
- WidgetBase
- Material
- loot-filter-policy.ts
- generateMap
- ExiladoPriceApi
- mod-regex.ts
- config.service.ts
- LootFiltersPanelComponent
- vendor-regex.ts
- ve
- scripts
- craft-types.ts
- schematics
- qe
- with
- AlarmsComponent
- game-text.ts
- economy.component.ts
- settings.component.ts
- test-invites.mjs
- mod-regex.component.ts
- Ie
- backend/package.json
- models.ts
- ItemInfoComponent
- registerIpc
- import-poe2db-names.mjs
- session-tracker.service.ts
- builds.component.ts
- compilerOptions
- import-icons.mjs
- SessionTrackerService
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
- map-regex.ts
- NumFieldComponent
- map-parser.ts
- IntroComponent
- scene.component.ts
- price-data.service.ts
- allowScripts
- hidePrice
- ObsAppViewService
- test-loot-filter-install.mjs
- apply-quest-rewards.mjs
- ClanInspectComponent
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
- import-poe2db-gear-icons.mjs
- ShellComponent
- guia-do-exilado
- campaign-rewards.component.ts
- ClanLootFilter
- firstUnrevealed
- GuideIconsService
- PriceTipComponent
- ref_node_fs
- ChannelBadgeComponent
- ClickOutsideDirective
- package.json
- guides.component.ts
- r
- GearItemData
- VendorGroup
- createMainWindow
- CurrencyWealthService
- NavVisibilityService
- LogWatcher
- ToolsComponent
- import-reward-names.mjs
- guides-index.ts

## God Nodes (most connected - your core abstractions)
1. `@angular/core` - 87 edges
2. `CraftComponent` - 72 edges
3. `LocalSocialStore` - 70 edges
4. `handleApiRequest()` - 70 edges
5. `NeonSocialStore` - 62 edges
6. `constructor()` - 60 edges
7. `SocialApiService` - 59 edges
8. `PriceCheckComponent` - 59 edges
9. `registerIpc()` - 54 edges
10. `SocialStore` - 50 edges

## Surprising Connections (you probably didn't know these)
- `install()` --calls--> `installFilter()`  [EXTRACTED]
  scripts/test-loot-filter-install.mjs → electron/loot-filters.cjs
- `draft()` --calls--> `emptyDraft()`  [EXTRACTED]
  scripts/test-loot-filters.mjs → src/app/features/clan/loot-filters.ts
- `server` --calls--> `handleApiRequest()`  [EXTRACTED]
  backend/scripts/dev-server.mjs → backend/lib/router.ts
- `server` --calls--> `handleApiRequest()`  [EXTRACTED]
  backend/scripts/test-api.mjs → backend/lib/router.ts
- `server` --calls--> `handleApiRequest()`  [EXTRACTED]
  backend/scripts/test-invites.mjs → backend/lib/router.ts

## Import Cycles
- None detected.

## Communities (161 total, 45 thin omitted)

### Community 0 - "rrweb.min.js"
Cohesion: 0.02
Nodes (86): addAction(), addEvent(), As(), async(), attachIframe(), attachLinkElement(), Ba(), backToNormal() (+78 more)

### Community 1 - "bridge.ts"
Cohesion: 0.03
Nodes (16): browserFallback(), FilterFail, FilterInstallReply, FilterInstallRequest, HudCommand, LocalFilterContent, PriceReply, QuickRegexItem (+8 more)

### Community 2 - "app.config.ts"
Cohesion: 0.12
Nodes (7): App, appConfig, routes, PersistedState, UpdateService, EMPTY, StateService

### Community 3 - "CampaignComponent"
Cohesion: 0.05
Nodes (10): CampaignBonus, FlatStep, GuideOptional, GuideStep, RewardItem, CampaignComponent, CampaignRewardsComponent, toggled() (+2 more)

### Community 4 - "main.cjs"
Cohesion: 0.04
Nodes (57): { app, BrowserWindow, ipcMain, clipboard, powerMonitor, shell, dialog, screen, globalShortcut, Tray, Menu, nativeImage, protocol, net }, appZoom(), BASE_HUD, config, createMainWindow(), createTray(), dispatchDeepLink(), fs (+49 more)

### Community 5 - "PriceCheckComponent"
Cohesion: 0.06
Nodes (5): ItemFilterState, ListedOption, NumFilter, StatFilter, PriceCheckComponent

### Community 6 - "l"
Cohesion: 0.10
Nodes (56): addShadowRoot(), al(), body(), c(), cl(), l(), o(), d() (+48 more)

### Community 7 - "game-icon.component.ts"
Cohesion: 0.29
Nodes (5): @angular/platform-browser@^22.3.0, @angular/platform-browser, GAME_PNG, GameIconComponent, ICONS

### Community 8 - "test-social-parsers.mjs"
Cohesion: 0.10
Nodes (22): areaEv, deathEv, dEn, dps, dPt, gearItem, gEv, parsed (+14 more)

### Community 9 - "data.service.ts"
Cohesion: 0.10
Nodes (18): DataService, swapGameTerms(), AreaInfo, GemInfo, GuideFile, FARM_PRESETS, RANK_COUNT, skullsOf() (+10 more)

### Community 10 - "craft.component.ts"
Cohesion: 0.08
Nodes (43): MatTab, ModView, OriginTab, Side, TIER_ORDER, addRandom(), alloyMaterials(), apply() (+35 more)

### Community 12 - "LocalSocialStore"
Cohesion: 0.08
Nodes (3): buildSearchText(), emptyDb(), LocalSocialStore

### Community 13 - "package.json"
Cohesion: 0.08
Nodes (25): devDependencies, @angular/build@^22.3.0, @angular/cli@^22.3.0, @angular/common@^22.3.0, @angular/core@^22.3.0, @angular/forms@^22.3.0, @angular/router@^22.3.0, concurrently@^10.0.7 (+17 more)

### Community 15 - "handleApiRequest"
Cohesion: 0.08
Nodes (7): handleApiRequest(), HttpError, parseOrThrow(), readJsonBody(), requireClanMember(), requireUser(), SocialStore

### Community 16 - "applyMutation"
Cohesion: 0.07
Nodes (40): addMediaElements(), applyMutation(), attachDocumentToIframe(), Bi(), collectIframeAndAttachDocument(), debug(), deserializeAndPreloadCanvasEvents(), destroy() (+32 more)

### Community 17 - "SocialApiService"
Cohesion: 0.10
Nodes (3): SocialCaptureMode, SocialApiService, StashRule

### Community 18 - "NeonSocialStore"
Cohesion: 0.06
Nodes (10): CODE_ALPHABET, CODE_LENGTH, generateToken(), hashSecret(), isValidShortCode(), normalizeShortCode(), normCurrency(), NeonSocialStore (+2 more)

### Community 19 - "registerHotkeys"
Cohesion: 0.17
Nodes (28): broadcastConfig(), clipboardTick(), clipboardTickInner(), closeMacroMenu(), closeRegexMenu(), detectGameLanguage(), dlog(), doShowItem() (+20 more)

### Community 20 - "constructor"
Cohesion: 0.08
Nodes (37): applyAdoptedStyleSheet(), applyIncremental(), applyInput(), applyScroll(), applySelection(), applyStyleDeclaration(), applyStyleSheetMutation(), applyStyleSheetRule() (+29 more)

### Community 21 - "updater.cjs"
Cohesion: 0.10
Nodes (17): setLang(), tr(), applyLang(), looksLikeItem(), openCraftOfExile(), { app }, crypto, fs (+9 more)

### Community 22 - "price-build.ts"
Cohesion: 0.09
Nodes (34): applyQuality(), applyRange(), ATTR, AUG_CATEGORY, AUG_CLASSES, avgRange(), baseRuneSockets(), bounds() (+26 more)

### Community 23 - "s"
Cohesion: 0.09
Nodes (36): a(), append(), Di(), E(), each(), fromLineAndColumn(), fromOffset(), get() (+28 more)

### Community 24 - "decl"
Cohesion: 0.09
Nodes (36): atrule(), beforeAfter(), block(), comment(), decl(), emptyRule(), end(), endFile() (+28 more)

### Community 25 - "loot-filters-panel.component.ts"
Cohesion: 0.11
Nodes (24): body, draft(), own, third, FilterErrorCode, LocalFilterFile, canOfferFallback(), DraftIssue (+16 more)

### Community 26 - "local-store.ts"
Cohesion: 0.09
Nodes (42): generateRecoveryCode(), generateShortCode(), LocalDbData, StoredClan, StoredCurrency, StoredGear, StoredLootFilter, StoredLootFilterPublication (+34 more)

### Community 27 - "@angular/core"
Cohesion: 0.10
Nodes (31): @angular/core, @angular/forms, @angular/router, EN, DICTS, TPipe, PT_BR, CompareRow (+23 more)

### Community 28 - "builds.service.ts"
Cohesion: 0.07
Nodes (12): BuildsComponent, BuildCreator, BuildEntry, BuildLink, BuildLinkType, BuildPurpose, BuildsService, BuildStatus (+4 more)

### Community 29 - "CampaignSettingsComponent"
Cohesion: 0.17
Nodes (3): CampaignSettingsComponent, ItemSettingsComponent, RegexSettingsComponent

### Community 31 - "router.ts"
Cohesion: 0.08
Nodes (39): canManageInvites(), canRevokeInvites(), canViewInvites(), invitesVisibleTo(), isInviteActive(), Bucket, buckets, checkRateLimit() (+31 more)

### Community 32 - "registerIpc"
Cohesion: 0.12
Nodes (29): applyZoom(), createItemWindow(), createMacroWindow(), createPriceTipWindow(), createPriceWindow(), createRegexWindow(), createWidgetWindow(), evalWidgets() (+21 more)

### Community 33 - "ref_node_path"
Cohesion: 0.12
Nodes (10): fs, JsonStore, path, byId, mods, out, text, { app, BrowserWindow } (+2 more)

### Community 34 - "TradeClient"
Cohesion: 0.13
Nodes (8): ALLOWED_HOSTS, { app, net }, fs, NINJA_TYPES, path, RateGate, TradeClient, TradeError

### Community 35 - "PriceService"
Cohesion: 0.07
Nodes (20): buildExchangeQuery(), buildSearchQuery(), Listing, PricePlan, BulkRow, ExchangeResult, FetchedItem, ListingRow (+12 more)

### Community 37 - "win32.cjs"
Cohesion: 0.12
Nodes (31): cancelClipRestore(), obsCursorTick(), passEscToGame(), readClipboardText(), sendChatCommand(), stableForeground(), startPriceCheck(), copyItemForPrice() (+23 more)

### Community 38 - "ObsServer"
Cohesion: 0.11
Nodes (6): crypto, fs, http, ObsServer, path, pipeFile()

### Community 39 - "check-i18n.mjs"
Cohesion: 0.07
Nodes (23): at(), BLOCKS, BUILD_KEYS, BUILD_REQUIRED, buildContent(), CATEGORIES, CREATOR_KEYS, GUIDE_KEYS (+15 more)

### Community 40 - "test-craft-engine.mjs"
Cohesion: 0.07
Nodes (26): a, alloys, bones, c, d, data, dl, ds (+18 more)

### Community 42 - "price-check.component.ts"
Cohesion: 0.13
Nodes (23): BASE_PAGES, cleanSuffix(), headerKind(), ItemMod, magicBase(), ModKind, ModOrigin, ParsedItem (+15 more)

### Community 44 - "item-lang.ts"
Cohesion: 0.13
Nodes (20): ATTR, buildDicts(), buildNameMap(), buildStatMap(), candRegex(), Entries, FLAGS, isPtItemText() (+12 more)

### Community 45 - "import-poe2db-regex.mjs"
Cohesion: 0.09
Nodes (34): ATTRS, build(), cacheDir, cards(), decimals(), ENT, implicitOf(), lines() (+26 more)

### Community 46 - "social-api.service.ts"
Cohesion: 0.09
Nodes (19): FilterOp, SOCIAL_API_URL, CharacterSummary, ClanInvite, ClanLoanPayment, ClanRole, CodeLookupResult, CompositeWeights (+11 more)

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

### Community 53 - "WidgetBase"
Cohesion: 0.13
Nodes (8): ExiladoBridge, EnvInfo, WidgetCommand, WidgetKind, WidgetSnapshot, WidgetAlarmComponent, WidgetNoteComponent, WidgetBase

### Community 54 - "Material"
Cohesion: 0.13
Nodes (6): Group, essenceType(), genericText(), CraftMod, CraftSocket, Material

### Community 55 - "loot-filter-policy.ts"
Cohesion: 0.13
Nodes (15): assertCanPublish(), assertFilterContent(), BLOCK_KEYWORDS, checkFilterContent(), EXTERNAL_KEYWORDS, FilterContentCheck, FilterContentCode, LootFilterError (+7 more)

### Community 56 - "generateMap"
Cohesion: 0.17
Nodes (22): addAnnotation(), applyPrevMaps(), clearAnnotation(), content(), css(), generate(), generateMap(), generateString() (+14 more)

### Community 58 - "mod-regex.ts"
Cohesion: 0.06
Nodes (22): buildModSearch(), clean(), COMMON, ModRegexComponent, dotted(), hasMin(), ModLang, ModSearchInput (+14 more)

### Community 59 - "config.service.ts"
Cohesion: 0.09
Nodes (26): CONFIG_VERSION, DEFAULT_CONFIG, merge(), SEED_STRINGS, ALARM_PRESETS, CATEGORY, code(), MACROS (+18 more)

### Community 60 - "LootFiltersPanelComponent"
Cohesion: 0.14
Nodes (8): FilterDraft, formatBytes(), LootFilterRevision, OwnLootFilter, LootFiltersPanelComponent, toUploadBody(), validateDraft(), ClanInfo

### Community 61 - "vendor-regex.ts"
Cohesion: 0.12
Nodes (17): ALLOWED, ALLW, ARM, atLeast(), atMost(), ATTACKW, buildVendorRegex(), JEW (+9 more)

### Community 62 - "ve"
Cohesion: 0.11
Nodes (17): bs(), ci(), ea(), Fo(), Go(), Ho(), jo(), Ko() (+9 more)

### Community 63 - "scripts"
Cohesion: 0.09
Nodes (22): scripts, app, build, check:i18n, content, craft:data, dev, dist (+14 more)

### Community 64 - "craft-types.ts"
Cohesion: 0.14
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
Cohesion: 0.15
Nodes (14): ARTICLES, GAME_TERMS, GameTerm, gameTermText(), plural(), resolveGameMarkers(), ADJECTIVES, build() (+6 more)

### Community 70 - "economy.component.ts"
Cohesion: 0.08
Nodes (11): IconsService, Fav, KINDS, Row, SortKey, AtlasComponent, AtlasMap, bossLabel() (+3 more)

### Community 71 - "settings.component.ts"
Cohesion: 0.17
Nodes (11): ObsStatus, ConfigService, AppConfig, NAV_SETTINGS_PATH, NAV_TABS, NavTabId, TOOL_TABS, ToolTabId (+3 more)

### Community 72 - "test-invites.mjs"
Cohesion: 0.12
Nodes (12): handler(), getStore(), port, server, store, { port }, server, store (+4 more)

### Community 73 - "mod-regex.component.ts"
Cohesion: 0.11
Nodes (17): SavedString, ATTRS, BASE_CLASSES, RARITIES, ModMode, RegexModData, ModKind, ModRegexState (+9 more)

### Community 74 - "Ie"
Cohesion: 0.14
Nodes (16): disableInteract(), Do(), document(), Ie(), il(), jr(), ll(), lo() (+8 more)

### Community 75 - "backend/package.json"
Cohesion: 0.07
Nodes (32): dependencies, dotenv@^16.4.7, @neondatabase/serverless@^1.0.0, zod@^3.24.2, description, devDependencies, tsx@^4.19.3, @types/node@^22.10.0 (+24 more)

### Community 76 - "models.ts"
Cohesion: 0.07
Nodes (33): rxjs, bridge, UpdateStatus, I18n, LogWatcherService, GameNamesMode, GemList, GuideAct (+25 more)

### Community 78 - "registerIpc"
Cohesion: 0.15
Nodes (26): baseFileName(), checkContent(), crypto, decodeFile(), defaultFilterFolder(), fs, installFilter(), isRecognizedFolder() (+18 more)

### Community 79 - "import-poe2db-names.mjs"
Cohesion: 0.14
Nodes (8): areaData, areas, bases, CATEGORIES, classes, out, UA, uniques

### Community 80 - "session-tracker.service.ts"
Cohesion: 0.14
Nodes (25): ctx, legacy, mig, multi, r, renamed, scoped, unnamed (+17 more)

### Community 81 - "builds.component.ts"
Cohesion: 0.10
Nodes (16): ChannelStatus, ChannelService, DISCORD_URL, DOCS_URL, GITHUB_URL, SUPPORT_URL, TWITCH_URL, YOUTUBE_URL (+8 more)

### Community 82 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, lib, module, moduleResolution, noEmit, resolveJsonModule (+4 more)

### Community 83 - "import-icons.mjs"
Cohesion: 0.15
Nodes (10): ALLOY, jobs, KINDS, miscDir, names, outDir, queue, root (+2 more)

### Community 85 - "import-exileui-data.mjs"
Cohesion: 0.17
Nodes (10): ACT_IDS, areas, areasRaw, ATTR, gems, gemsRaw, header, NAME_OVERRIDES (+2 more)

### Community 86 - "import-map-mods-pt.mjs"
Cohesion: 0.17
Nodes (8): data, en, file, index, OVERRIDE, pt, root, UA

### Community 87 - "import-poe2db-icons.mjs"
Cohesion: 0.18
Nodes (8): dir, extraFile, failed, have(), miscDir, root, todo, want

### Community 88 - "SessionTrackerService"
Cohesion: 0.09
Nodes (23): base, cloudSlots, local, merged, multi, multiInput, noCloud, r1 (+15 more)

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
Cohesion: 0.15
Nodes (7): ChannelWatcher, clean(), { net }, STATUS_URLS, { contextBridge, ipcRenderer }, electron@^45.5.0, electron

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
Cohesion: 0.29
Nodes (3): modText(), PoolGroup, CraftRow

### Community 113 - "map-regex.ts"
Cohesion: 0.18
Nodes (15): atLeastNum(), buildMapSearch(), buildMapTokens(), buildMapTokensPt(), COMMON, COMMON_PT, FindMode, MAP_PROPS (+7 more)

### Community 115 - "map-parser.ts"
Cohesion: 0.39
Nodes (8): MapModType, lineMatches(), MapModDef, MapModHit, normalizeModLine(), numbers(), parseMap(), SUMMARY

### Community 117 - "scene.component.ts"
Cohesion: 0.25
Nodes (3): Palette, PALETTES, SceneComponent

### Community 118 - "price-data.service.ts"
Cohesion: 0.10
Nodes (14): augCategoryOf(), AnointData, Augment, normalizeStat(), normalizeTrade(), OptionStat, PriceDataService, RawItemGroup (+6 more)

### Community 119 - "allowScripts"
Cohesion: 0.29
Nodes (7): allowScripts, electron-winstaller@5.4.0, esbuild@0.28.2, koffi@3.3.8, lmdb, msgpackr-extract, @parcel/watcher

### Community 120 - "hidePrice"
Cohesion: 0.40
Nodes (6): endPriceDrag(), hidePrice(), hidePriceTip(), priceTick(), startPriceWatch(), stopPriceWatch()

### Community 121 - "ObsAppViewService"
Cohesion: 0.38
Nodes (3): rrweb@^2.2.2, rrweb, ObsAppViewService

### Community 122 - "test-loot-filter-install.mjs"
Cohesion: 0.13
Nodes (8): install(), realMethods, require, root, sha(), allBases, dir, root

### Community 123 - "apply-quest-rewards.mjs"
Cohesion: 0.33
Nodes (4): file, guide, MAIN, OPTIONAL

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

### Community 136 - "import-poe2db-gear-icons.mjs"
Cohesion: 0.20
Nodes (8): CLASSES, data, decode(), failed, mapFile, outDir, parse(), root

### Community 138 - "guia-do-exilado"
Cohesion: 0.40
Nodes (5): prefix, projectType, root, sourceRoot, guia-do-exilado

### Community 140 - "campaign-rewards.component.ts"
Cohesion: 0.17
Nodes (12): QuestReward, KIND_ICON, Row, INTERLUDE, KIND_WORDS, plain(), RewardKind, rewardMatcher() (+4 more)

### Community 147 - "ref_node_fs"
Cohesion: 0.13
Nodes (8): BOSSES, data, file, UA, dest, file, out, data

### Community 150 - "package.json"
Cohesion: 0.09
Nodes (22): author, dependencies, @fontsource/source-sans-3@^5.3.1, koffi@^3.3.8, description, @angular/compiler@^22.3.0, @angular/compiler-cli@^22.3.0, prettier@^3.8.1 (+14 more)

### Community 151 - "guides.component.ts"
Cohesion: 0.14
Nodes (13): DecisionTreeComponent, CurrencyRow, GUIDE_CATEGORIES, GUIDE_LEVELS, GuideBlock, GuideCategory, GuideChapter, GuideLevel (+5 more)

### Community 154 - "GearItemData"
Cohesion: 0.22
Nodes (5): baseIcons, GearPaperdollComponent, loadBaseIcons(), Tip, GearItemData

### Community 157 - "createMainWindow"
Cohesion: 0.32
Nodes (7): closeSplash(), finishSplash(), showSplash(), fontBase64(), fs, path, splashHtml()

### Community 160 - "LogWatcher"
Cohesion: 0.26
Nodes (5): BUGGED_IDS, fs, LogWatcher, parseLine(), parsePlayedMatch()

### Community 163 - "import-reward-names.mjs"
Cohesion: 0.29
Nodes (4): data, file, names, UA

## Knowledge Gaps
- **45 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `I18n` connect `models.ts` to `PriceService`, `economy.component.ts`, `settings.component.ts`, `data.service.ts`, `craft.component.ts`, `price-check.component.ts`, `campaign-rewards.component.ts`, `mod-regex.component.ts`, `config.service.ts`, `builds.component.ts`, `guides.component.ts`, `loot-filters-panel.component.ts`, `@angular/core`, `builds.service.ts`, `ve`?**
  _High betweenness centrality (0.267) - this node is a cross-community bridge._
- **Are the 41 inferred relationships involving `handleApiRequest()` (e.g. with `.addLoanPayment()` and `.addLootFilterRevision()`) actually correct?**
  _`handleApiRequest()` has 41 INFERRED edges - model-reasoned connections that need verification._
- **Should `rrweb.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.017420283268954024 - nodes in this community are weakly interconnected._
- **Why does `qo()` connect `ve` to `rrweb.min.js`?**
  _High betweenness centrality (0.129) - this node is a cross-community bridge._
- **Should `bridge.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.031235431235431235 - nodes in this community are weakly interconnected._
- **Why does `zi()` connect `ve` to `rrweb.min.js`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Should `app.config.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.11594202898550725 - nodes in this community are weakly interconnected._