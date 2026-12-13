/**
 * Tycoon-mode strings in Bahasa Indonesia (default) and English.
 * `Strings` is the contract: both languages must fill every key, so a missing
 * translation is a type error, not a blank button.
 */

import type { ShopItemId } from "@game/tycoon/shop";
import type { StartDifficulty, StartModeId } from "@game/tycoon/startModes";
import type { BranchId, CityId, FacilityId, LotNumber, RushId, StaffRole } from "@game/tycoon/data";
import type { MissingCode } from "@game/tycoon/economy";
import type { GoalId } from "@game/tycoon/goals";
import type { MissionMetric, MissionTier } from "@game/tycoon/missions";
import type { Bottleneck, ChallengeTier } from "@game/tycoon/rushChallenge";
import type { Phase, Season } from "@game/tycoon/calendar";
import type { WeatherType } from "@game/tycoon/weather";
import type { ReasonCode } from "@game/tycoon/state";
import type { DecorId, DesignRoom, FinishId, FloorId, FurnitureId, WallId } from "@game/tycoon/designCatalog";
import type { SpotIssue } from "@game/tycoon/layout";
import type { BoardType } from "@sb/leaderboards";

export type Lang = "id" | "en";

interface Strings {
  readonly ui: {
    readonly build: string;
    readonly staff: string;
    readonly menu: string;
    /** The ☰ button for Peringkat, Statistik and Pengaturan (§3.7 U7). */
    readonly moreMenu: string;
    readonly map: string;
    readonly goals: string;
    readonly perMin: string;
    readonly served: string;
    readonly statsLabel: string;
    readonly dockLabel: string;
    readonly open: string;
    readonly nextGoal: string;
    readonly claim: string;
    readonly claimReward: string;
    readonly closePanel: string;
    readonly lvl: string;
    /** The ribbon on the purchase card that fixes today's limit (§3.7 U3). */
    readonly saran: string;
    /** The ⓘ toggle that opens a purchase card's details. */
    readonly moreInfo: string;
    readonly locked: string;
    readonly owned: string;
    readonly forSale: string;
    readonly max: string;
    readonly buildBtn: string;
    readonly upgradeBtn: string;
    readonly needs: string;
    readonly hire: string;
    readonly fullTeam: string;
    readonly dismiss: string;
    readonly dismissed: string;
    readonly wagePerDay: string;
    readonly addStoveFirst: string;
    readonly unlock: string;
    readonly improve: string;
    readonly mastered: string;
    readonly buyLand: string;
    readonly buyLotFirst: string;
    readonly lotN: string;
    readonly yourFirstBuilding: string;
    readonly done: string;
    readonly ready: string;
    readonly reward: string;
    readonly menuNote: string;
    readonly budgetLine: string;
    readonly budgetOver: string;
    readonly budgetOk: string;
    readonly budgetHigh: string;
    readonly budgetHighHint: string;
    readonly sellsFor: string;
    readonly sellsForHere: string;
    /** A recipe dish's stock on its menu card (§9): servings left, or sold out. */
    readonly stockLeft: string;
    readonly soldOutBadge: string;
    /** "{dish}" and "{pct}" placeholders. */
    readonly localSpecialty: string;
    readonly localBadge: string;
    readonly guestsPerMin: string;
    readonly flowArrivals: string;
    readonly flowSeating: string;
    readonly flowKitchen: string;
    readonly flowService: string;
    readonly tipClosed: string;
    readonly tipArrivals: string;
    readonly tipSeating: string;
    readonly tipKitchen: string;
    readonly tipService: string;
    readonly addDish: string;
    readonly welcomeBack: string;
    readonly awayFor: string;
    readonly collect: string;
    readonly collected: string;
    readonly goalDone: string;
    readonly upgraded: string;
    readonly hired: string;
    readonly dishImproved: string;
    readonly landBought: string;
    readonly branchOpened: string;
    readonly nowViewing: string;
    readonly language: string;
    readonly sound: string;
    readonly legendMine: string;
    readonly legendHere: string;
    readonly legendOrder: string;
    readonly repLevel: string;
    readonly repPoints: string;
    readonly repPointsMax: string;
    readonly repUp: string;
    readonly repTitles: readonly string[];
    readonly repHint: string;
    /** The level panel (gameplay-loop.md §8.2.1). */
    readonly levelTitle: string;
    readonly levelSub: string;
    readonly levelPoints: string;
    readonly levelLeft: string;
    readonly levelMax: string;
    readonly earnTitle: string;
    readonly earnProfit: string;
    readonly earnToday: string;
    readonly earnTodayNone: string;
    readonly earnMissions: string;
    readonly earnGift: string;
    readonly earnOffline: string;
    readonly perksTitle: string;
    readonly perkTitle: string;
    readonly perkEra: string;
    readonly perkReached: string;
    readonly perkAway: string;
    readonly perksAll: string;
    readonly levelNote: string;
    readonly editProfile: string;
    readonly dailyTitle: string;
    readonly dailyShort: string;
    readonly shopTitle: string;
    readonly leaderboardTitle: string;
    readonly statisticsTitle: string;
    readonly profileTitle: string;
    readonly settingsTitle: string;
    readonly accountSection: string;
    readonly guestStatus: string;
    readonly signedInStatus: string;
    readonly cloudOff: string;
    readonly loginGoogle: string;
    readonly loginOpening: string;
    readonly loginFailed: string;
    readonly saveNow: string;
    readonly savedOnline: string;
    readonly saveFailed: string;
    readonly signOut: string;
    readonly profileSection: string;
    readonly edit: string;
    readonly soundOn: string;
    readonly soundOff: string;
    readonly musicOn: string;
    readonly musicOff: string;
    readonly textSize: string;
    readonly textNormal: string;
    readonly textLarge: string;
    readonly textXL: string;
    readonly volumeMaster: string;
    readonly volumeMusic: string;
    readonly volumeSfx: string;
    readonly volumeAmbient: string;
    readonly profileEditTitle: string;
    readonly profileHint: string;
    readonly profileName: string;
    readonly profilePlaceholder: string;
    readonly profileGender: string;
    readonly genderPria: string;
    readonly genderWanita: string;
    readonly honorific: Readonly<Record<"pria" | "wanita", string>>;
    readonly profileStart: string;
    readonly profileTab1: string;
    readonly profileTab2: string;
    readonly profileNext: string;
    readonly profileBack: string;
    readonly start: {
      readonly title: string;
      readonly noDebt: string;
      readonly withLoan: string;
      readonly noLoan: string;
      readonly modes: Readonly<Record<StartModeId, { readonly name: string; readonly blurb: string }>>;
      readonly difficulty: Readonly<Record<StartDifficulty, string>>;
    };
    readonly profileSave: string;
    readonly profileSaved: string;
    readonly welcomeOwner: string;
    readonly shopShort: string;
    readonly shopHint: string;
    readonly shopTest: string;
    readonly shopUnavailable: string;
    readonly shopOwned: string;
    readonly shopThanks: string;
    readonly shopFailed: string;
    readonly shopGives: string;
    readonly shopItems: Readonly<Record<ShopItemId, { readonly name: string; readonly desc: string }>>;
    readonly testPayTitle: string;
    readonly testPayBody: string;
    readonly testPayOk: string;
    readonly cancel: string;
    readonly dailyHint: string;
    readonly dailyPoints: string;
    readonly dailyMissed: string;
    readonly dailyDay: string;
    readonly dailyClaim: string;
    readonly dailyDone: string;
    readonly dailyBack: string;
    readonly dailyGot: string;
    readonly starUp: string;
    readonly nextStar: string;
    readonly allStars: string;
    readonly mapTitle: string;
    readonly mapHint: string;
    readonly here: string;
    readonly visit: string;
    readonly openBranch: string;
    readonly prices: string;
    readonly cityLockedNote: string;
    readonly comingSoon: string;
    readonly cityComingSoonNote: string;
    readonly designSoonTitle: string;
    readonly soonShort: string;
    readonly designSoonNote: string;
    readonly branchesHere: string;
    readonly buildRoom: string;
    readonly saleSign: string;
    readonly lockedSign: string;
    readonly billboardTagline: string;
    readonly mapButton: string;
    readonly visitTitle: string;
    readonly visitOpen: string;
    readonly visitLocked: string;
    readonly backHome: string;
    readonly lookAround: string;
    readonly needBranchHere: string;
    readonly vacantSign: string;
    readonly tapToOpen: string;
    readonly eventBurnoutTitle: string;
    readonly eventBurnoutEffect: string;
    readonly eventBurnoutFix: string;
    readonly eventBurnoutFixFull: string;
    readonly eventBurnoutTight: string;
    readonly eventBurnoutLoose: string;
    readonly eventBreakTitle: string;
    readonly eventBreakFix: string;
    readonly fatigueTitle: string;
    readonly fatigueFix: string;
    readonly fatigueWarn: string;
    readonly fatigueLabel: string;
    readonly actionBreak: string;
    readonly actionTreat: string;
    readonly eventLeft: string;
    readonly eventStarted: string;
    readonly localSaveFailed: string;
    readonly missionsTitle: string;
    readonly dailyCount: string;
    readonly dailyBonusHint: string;
    readonly dailyAllDone: string;
    readonly dailyTomorrow: string;
    readonly reroll: string;
    readonly rerollLabel: string;
    readonly missionProgress: string;
    readonly missionClaimed: string;
    readonly missionBonus: string;
    readonly pathTitle: string;
    readonly pathStep: string;
    readonly pathDone: string;
    readonly walkoutPop: string;
    readonly cloudLoaded: string;
    readonly missionAt: string;
    readonly ratingChip: string;
    readonly ratingAbout: string;
    readonly turnedAwayPop: string;
    /** Over a guest who left because their dish and every other one sold out (§9). */
    readonly soldOutPop: string;
    readonly challengeGoal: string;
    readonly challengeHint: Readonly<Record<Bottleneck, string>>;
    readonly challengePick: string;
    readonly challengeTierLine: string;
    readonly challengeNeed: string;
    readonly challengeAuto: string;
    readonly challengeRiskShort: Readonly<Record<ChallengeTier, string>>;
    readonly challengeRisk: Readonly<Record<ChallengeTier, string>>;
    readonly challengeProgress: string;
    readonly challengeObserve: string;
    readonly challengeWon: string;
    readonly challengeWonStake: string;
    readonly challengeLost: string;
    readonly challengeLostCost: string;
    readonly challengeLostReviews: string;
    readonly challengeCleared: string;
    readonly nightElectricity: string;
  };
  readonly facility: Readonly<Record<FacilityId, { readonly name: string; readonly blurb: string }>>;
  readonly lot: Readonly<Record<LotNumber, string>>;
  readonly staff: Readonly<Record<StaffRole, { readonly name: string; readonly desc: string }>>;
  readonly mission: Readonly<Record<MissionMetric, string>>;
  readonly tier: Readonly<Record<MissionTier, string>>;
  readonly goal: Readonly<Record<GoalId, string>>;
  readonly reason: Readonly<Record<ReasonCode, string>>;
  readonly missing: Readonly<Record<MissingCode, string>>;
  readonly city: Readonly<Record<CityId, string>>;
  readonly loc: Readonly<Record<BranchId, string>>;
  readonly calendar: {
    readonly weekday: readonly string[];
    readonly weekdayShort: readonly string[];
    readonly month: readonly string[];
    readonly phase: Readonly<Record<Phase, string>>;
    readonly season: Readonly<Record<Season, string>>;
    readonly chip: string;
    readonly chipLabel: string;
    readonly title: string;
    readonly date: string;
    readonly dayN: string;
    readonly today: string;
    readonly thisWeek: string;
    readonly monthTitle: string;
    readonly timeline: string;
    readonly now: string;
    readonly noRush: string;
    readonly everyDay: string;
    readonly about: string;
    readonly closedTitle: string;
    readonly summary: string;
    readonly reopen: string;
    readonly special: Readonly<Record<"newYear" | "independence", string>>;
    /** Weather (§4.8): its name, what it does, today's and tomorrow's line. */
    readonly weather: Readonly<Record<WeatherType, string>>;
    readonly effectGuests: string;
    readonly effectDrinks: string;
    readonly effectNone: string;
    readonly weatherToday: string;
    readonly besok: string;
    readonly counterTip: string;
    readonly counters: Readonly<Record<"awning" | "indoor_seating" | "backup_power" | "cold_storage" | "drainage", string>>;
    readonly forecastNote: string;
    readonly secToday: string;
    readonly secReview: string;
    readonly secTomorrow: string;
    /** The closing card's shift stars (§4) and its two buttons (§3.1). */
    readonly starsLabel: string;
    readonly starsWhy: Readonly<Record<"all" | "walkouts" | "satisfaction", string>>;
    readonly starsPoints: string;
    readonly startNow: string;
    readonly rest: string;
    readonly resting: string;
    /** Stock on the closing card (§9): what ran out today and tonight's order for tomorrow. */
    readonly soldOut: string;
    readonly restock: string;
  };
  /** The market panel (§5.9 basic): who comes when, what they like, what they pick here. */
  readonly market: {
    readonly row: string;
    readonly open: string;
    readonly title: string;
    readonly sub: string;
    readonly type: Readonly<Record<"ojek" | "office" | "student" | "family" | "tourist" | "vip" | "foodie" | "begadang" | "delivery", string>>;
    readonly likes: Readonly<Record<"rice" | "noodles" | "drinks" | "soups" | "snacks" | "premium" | "specialty", string>>;
    readonly line: string;
    readonly hint: string;
  };
  /** The menu board (§8.4): slots, the special, roles and the menu report. */
  readonly menuBoard: {
    readonly slots: string;
    readonly focus: string;
    readonly special: string;
    readonly noSpecial: string;
    readonly onMenu: string;
    readonly addToMenu: string;
    readonly full: string;
    readonly makeSpecial: string;
    readonly isSpecial: string;
    readonly role: Readonly<Record<"andalan" | "pelengkap" | "untung" | "cepat" | "penarik" | "musiman", string>>;
    readonly paketRow: string;
    readonly paketNone: string;
    readonly paketOpen: string;
    readonly paketTitle: string;
    readonly paketSub: string;
    readonly paketFavorite: string;
    readonly paketRemove: string;
    readonly paketAdd: string;
    readonly paketEmpty: string;
    readonly opsTitle: string;
    readonly tilePaket: string;
    readonly tileOrder: string;
    readonly tileMarket: string;
    readonly tilePromo: string;
    readonly paketShort: string;
    readonly tileNone: string;
    readonly secActive: string;
    readonly secBench: string;
    readonly secLocked: string;
    readonly tabDishes: string;
    readonly tabOps: string;
    readonly group: Readonly<Record<"star" | "workhorse" | "puzzle" | "dog", string>>;
    readonly tip: Readonly<Record<"star" | "workhorse" | "puzzle" | "dog", string>>;
    readonly line: string;
    readonly open: string;
    readonly title: string;
    readonly sub: string;
    readonly row: string;
    readonly soldOutBusy: string;
    readonly soldOutShort: string;
    readonly empty: string;
  };
  /** Marketing campaigns (§7.4): the Promosi dialog, its row and the closing card's lines. */
  readonly campaign: {
    readonly title: string;
    readonly sub: string;
    readonly name: Readonly<Record<"spanduk" | "promo_medsos", string>>;
    readonly note: Readonly<Record<"spanduk" | "promo_medsos", string>>;
    readonly forecast: string;
    readonly warn: string;
    readonly repeat: string;
    readonly launch: string;
    readonly running: string;
    readonly none: string;
    readonly open: string;
    readonly viral: string;
    readonly report: string;
    readonly tomorrow: string;
    readonly stop: string;
    readonly rules: string;
  };
  /** Persiapan's stock order (§9 reorder assistant, §9.1 suppliers) and the emergency buy. */
  readonly order: {
    readonly title: string;
    readonly sub: string;
    readonly howMuch: string;
    readonly fromWho: string;
    readonly level: Readonly<Record<"hemat" | "seimbang" | "aman", { readonly name: string; readonly note: string }>>;
    readonly supplier: Readonly<Record<"agen" | "pasar", { readonly name: string; readonly note: string }>>;
    readonly cost: string;
    readonly tonight: string;
    readonly note: string;
    readonly forecast: string;
    readonly row: string;
    readonly open: string;
    readonly emergency: string;
  };
  /** The crew (§6.2): the day's candidates and the people on the payroll. */
  readonly crew: {
    readonly choose: string;
    readonly pickTitle: string;
    readonly pickSub: string;
    readonly stat: Readonly<Record<"speed" | "skill" | "stamina", string>>;
    readonly trait: Readonly<Record<"cekatan" | "ramah" | "teliti" | "kuat" | "kalem" | "pelupa" | "none", { readonly name: string; readonly note: string }>>;
    readonly wageDay: string;
    readonly empty: string;
    readonly joined: string;
    readonly released: string;
    readonly lv: string;
    readonly stamina: string;
    readonly tired: string;
    readonly release: string;
    readonly keepOne: string;
    readonly rosterNote: string;
  };
  readonly rush: Readonly<Record<RushId, { readonly title: string; readonly blurb: string }>>;
  readonly t2Phase2: {
    readonly prepWindow: {
      readonly title: string;
      readonly phaseLabel: string;
      readonly timeLeft: string;
      readonly skip: string;
      readonly weather: string;
      readonly guestMix: string;
      readonly guests: string;
      readonly suggested: string;
      readonly focus: string;
      readonly special: string;
      readonly lateOpen: string;
      readonly order: string;
      readonly marketing: string;
      readonly events: string;
      readonly none: string;
      readonly nextDay: string;
      readonly qty: string;
      readonly budget: string;
      readonly tier: string;
      readonly total: string;
      readonly phase: Readonly<Record<Phase, string>>;
    };
    readonly shiftReport: {
      readonly title: string;
      readonly stars: string;
      readonly starsDesc: string;
      readonly statement: string;
      readonly menuReport: string;
      readonly popularity: string;
      readonly popularityDesc: string;
      readonly warnings: string;
      readonly noWarnings: string;
    };
    readonly marketPanel: {
      readonly title: string;
      readonly guestMix: string;
      readonly phase: string;
      readonly share: string;
      readonly rival: string;
      readonly advantage: Readonly<Record<"higher" | "equal" | "lower", string>>;
    };
    readonly weather: {
      readonly title: string;
      readonly cerah: string;
      readonly berawan: string;
      readonly hujanRingan: string;
      readonly hujanDeras: string;
      readonly badai: string;
      readonly gelombangPanas: string;
      readonly banjir: string;
      readonly forecast: string;
      readonly accurate: string;
      readonly inaccurate: string;
      readonly effects: string;
      readonly arrivals: string;
      readonly coldDrinks: string;
      readonly takeaway: string;
      readonly terrace: string;
      readonly powerCut: string;
      readonly spoilage: string;
      readonly counter: string;
      readonly awning: string;
      readonly indoor: string;
      readonly backupPower: string;
      readonly coldStorage: string;
    };
    readonly campaigns: {
      readonly spanduk: string;
      readonly spandukDesc: string;
      readonly promoMedsos: string;
      readonly promoMedsosDesc: string;
      readonly promoPembukaan: string;
      readonly promoPembukaanDesc: string;
      readonly startCampaign: string;
      readonly forecast: string;
      readonly cost: string;
      readonly extraGuests: string;
      readonly capacityWarning: string;
      readonly viralPotential: string;
    };
    readonly suppliers: {
      readonly title: string;
      readonly pasar: string;
      readonly pasarDesc: string;
      readonly agen: string;
      readonly agenDesc: string;
      readonly darurat: string;
      readonly daruratDesc: string;
      readonly order: string;
      readonly qty: string;
      readonly price: string;
      readonly cost: string;
      readonly expected: string;
      readonly delivery: string;
      readonly sameDay: string;
      readonly nextDay: string;
      readonly reliability: string;
      readonly minOrder: string;
      readonly noMinOrder: string;
      readonly orderPlaced: string;
      readonly pending: string;
      readonly delivered: string;
      readonly late: string;
    };
    readonly ingredients: {
      readonly title: string;
      readonly stock: string;
      readonly batches: string;
      readonly expiry: string;
      readonly quality: string;
      readonly unused: string;
      readonly expired: string;
      readonly lowStock: string;
      readonly outOfStock: string;
      readonly reorder: string;
      readonly recommended: string;
      readonly cost: string;
      readonly projected: string;
      readonly stockoutPolicy: string;
      readonly stopSelling: string;
      readonly emergencyBuy: string;
      readonly substitute: string;
      readonly limit: string;
    };
  };
  readonly board: {
    readonly tabs: Readonly<Record<BoardType, string>>;
    readonly about: Readonly<Record<BoardType, string>>;
    readonly casual: string;
    readonly loading: string;
    readonly empty: string;
    readonly offline: string;
    readonly guest: string;
    readonly you: string;
    readonly yourRank: string;
    readonly weeklySoon: string;
  };
  readonly stats: {
    readonly hint: string;
    readonly served: string;
    readonly earned: string;
    readonly tips: string;
    readonly playTime: string;
    readonly bestSeller: string;
    readonly mastered: string;
    readonly busiest: string;
    readonly fastest: string;
    readonly byHour: string;
    readonly byHourEmpty: string;
    readonly chartLabel: string;
    readonly sales: string;
    readonly salesEmpty: string;
    readonly orders: string;
    readonly sold: string;
    readonly dishes: string;
    readonly seconds: string;
  };
  readonly books: {
    readonly title: string;
    readonly hint: string;
    readonly today: string;
    readonly dayN: string;
    readonly gross: string;
    readonly cogs: string;
    readonly tips: string;
    readonly wages: string;
    readonly rent: string;
    readonly utilities: string;
    readonly cleaning: string;
    /** §7 cost lines: QRIS fees and permits (a game estimate). */
    readonly fees: string;
    readonly permits: string;
    readonly maintenance: string;
    readonly net: string;
    readonly none: string;
    readonly byBranch: string;
    readonly closedProfit: string;
    readonly closedLoss: string;
    readonly offlineHint: string;
    readonly offlineLine: string;
    readonly offlineCosts: string;
    readonly offlineNone: string;
    readonly offlineBoost: string;
    readonly offlineSoldOut: string;
    readonly offlineOk: string;
    readonly repay: string;
    readonly loanPaid: string;
    readonly loanDelayed: string;
    readonly loanRepaid: string;
    readonly reserveWarn: string;
    readonly shiftStarsRep: string;
  };
  /** First-time coach marks and the Panduan dialog (gameplay-loop.md §3.7 U8a). */
  readonly coach: {
    readonly tips: Readonly<Record<"build" | "staff" | "menu" | "goals" | "finance" | "level" | "weather" | "campaign" | "order" | "report", string>>;
    readonly ok: string;
    readonly skipAll: string;
    readonly guide: string;
    readonly guideHint: string;
    readonly glossaryTitle: string;
    readonly glossary: readonly { readonly term: string; readonly def: string }[];
    readonly replay: string;
    readonly replayDone: string;
  };
  readonly explain: {
    readonly limitPrice: string;
    readonly limitArrivals: string;
    readonly limitSeating: string;
    readonly limitKitchen: string;
    readonly limitService: string;
    readonly limitMissing: string;
    readonly limitPaused: string;
    /** The panel header chip: the limit in two or three words (§3.7 U5). */
    readonly limitShort: Readonly<Record<"price" | "arrivals" | "seating" | "kitchen" | "service" | "missing" | "paused", string>>;
    readonly preview: string;
    readonly previewNeck: string;
    /** A purchase card's one effect chip (§3.7 U3). */
    readonly effectGuests: string;
    readonly effectProfit: string;
    readonly effectNone: string;
    readonly necks: Readonly<Record<"arrivals" | "seating" | "kitchen" | "service" | "closed", string>>;
    readonly tiers: Readonly<Record<"murah" | "normal" | "mahal", string>>;
    readonly tierProfit: string;
    /** The badge on the price tier that earns most (§3.7 U4). */
    readonly tierBest: string;
    readonly tierGroup: string;
    readonly forecastHint: string;
    readonly estimate: string;
    readonly gap: Readonly<Record<"partDay" | "walkouts" | "busier" | "quieter", string>>;
  };
  readonly finance: {
    readonly title: string;
    readonly recoveryTitle: string;
    readonly status: string;
    readonly locked: string;
    readonly lowNote: string;
    readonly biggest: string;
    readonly plan: string;
    readonly none: string;
    readonly pauseAct: string;
    readonly dismissAct: string;
    readonly sellAct: string;
    readonly supplierAct: string;
    readonly shrinkMenuAct: string;
    readonly stopCampaignAct: string;
    readonly bankLoanAct: string;
    readonly rescueAct: string;
    readonly branches: string;
    readonly pause: string;
    readonly reopen: string;
    readonly closedNow: string;
    /** Asked before closing the last open branch (§14 T1-8). */
    readonly lastOpenWarn: string;
    readonly lastOpenConfirm: string;
    readonly alertRecovery: string;
    readonly alertLow: string;
    readonly alertPaused: string;
    readonly started: string;
    readonly ended: string;
    readonly sell: string;
    readonly sold: string;
    readonly pausedTip: string;
    /** The Keuangan panel opened from the cash (§3.7 U1). */
    readonly money: {
      readonly title: string;
      readonly open: string;
      /** After today's running profit on the cash chip (§3.7 U2). */
      readonly chipToday: string;
      readonly today: string;
      readonly profit: string;
      readonly yesterday: string;
      readonly firstDay: string;
      readonly where: string;
      readonly noSales: string;
      readonly parts: Readonly<Record<"cogs" | "waste" | "marketing" | "wages" | "rent" | "other" | "profit" | "net", string>>;
      readonly assets: string;
      readonly cash: string;
      readonly debt: string;
      readonly noDebt: string;
      readonly safe: string;
      readonly week: string;
      readonly weekLine: string;
      readonly loanLine: string;
      readonly applyLoan: string;
      readonly loanTitle: string;
      readonly loanSub: string;
      readonly loanAmount: string;
      readonly loanTerms: string;
      readonly loanWeekly: string;
      readonly loanTotal: string;
      readonly loanNote: string;
      readonly loanConfirm: string;
      readonly loanReceived: string;
      readonly noLoanAvailable: string;
      readonly details: string;
      readonly warnTitle: string;
      readonly loansMenu: string;
      readonly loansHead: string;
      readonly loansSub: string;
      readonly loansSubFree: string;
      readonly bankTabSubOk: string;
      readonly bankTabSubLocked: string;
      readonly onlineTabSub: string;
      readonly onlineTabBusy: string;
      readonly bankProgress: string;
      readonly sumReceive: string;
      readonly sumPay: string;
      readonly sumTotal: string;
      readonly whenNow: string;
      readonly whenTomorrow: string;
      readonly perWeekShort: string;
      readonly perDayShort: string;
      readonly submitLoanAmt: string;
      readonly yourLoans: string;
      readonly noActiveLoans: string;
      readonly applySection: string;
      readonly lenderName: Readonly<Record<"family" | "bank" | "online" | "rescue", string>>;
      readonly lenderTag: Readonly<Record<"bank" | "online", string>>;
      readonly lenderBtn: string;
      readonly bankPending: string;
      readonly cancelPending: string;
      readonly scheduleWeekly: string;
      readonly scheduleDaily: string;
      readonly nextPay: string;
      readonly overdueLine: string;
      readonly bankChecks: {
        readonly minDays: string;
        readonly profit: string;
        readonly noLate: string;
        readonly notRecovery: string;
        readonly noOther: string;
        readonly limitLine: string;
      };
      readonly onlineWarnRecovery: string;
      readonly onlineBusy: string;
      readonly formAmount: string;
      readonly formTenor: string;
      readonly weeksUnit: string;
      readonly daysUnit: string;
      readonly summaryReceiveNow: string;
      readonly summaryReceiveTomorrow: string;
      readonly summaryTotal: string;
      readonly summaryEachWeek: string;
      readonly summaryEachDay: string;
      readonly summaryRateBank: string;
      readonly summaryRateOnline: string;
      readonly summaryWorstBank: string;
      readonly summaryWorstOnline: string;
      readonly submitLoan: string;
      readonly loanAppliedOnline: string;
      readonly loanAppliedBank: string;
      readonly loanCancelled: string;
    };
  };
  readonly design: {
    readonly title: string;
    readonly hint: string;
    readonly enter: string;
    readonly done: string;
    readonly renovating: string;
    readonly room: Readonly<Record<DesignRoom | "garden", string>>;
    readonly tab: Readonly<Record<"floor" | "wall" | "furniture" | "finish" | "layout" | "decor" | "signature", string>>;
    readonly buy: string;
    readonly use: string;
    readonly inUse: string;
    readonly needRep: string;
    readonly ambience: string;
    readonly ambienceBonus: string;
    readonly charm: string;
    readonly reset: string;
    readonly tapTable: string;
    readonly tapStove: string;
    readonly tapPlace: string;
    readonly tapDecor: string;
    readonly picked: string;
    readonly takeBack: string;
    readonly tableName: string;
    readonly stoveName: string;
    readonly placed: string;
    readonly removed: string;
    readonly moved: string;
    readonly noTables: string;
    readonly onlyOutdoor: string;
    readonly onlyIndoor: string;
    readonly spot: Readonly<Record<SpotIssue, string>>;
    readonly saveSignature: string;
    readonly signatureNamePlaceholder: string;
    readonly save: string;
    readonly noSignatures: string;
    readonly copyCode: string;
    readonly apply: string;
    readonly importSignature: string;
    readonly signatureCodePlaceholder: string;
    readonly import: string;
    readonly floor: Readonly<Record<FloorId, string>>;
    readonly wall: Readonly<Record<WallId, string>>;
    readonly furniture: Readonly<Record<FurnitureId, string>>;
    readonly finish: Readonly<Record<FinishId, string>>;
    readonly decor: Readonly<Record<DecorId, string>>;
  };
}

const id: Strings = {
  ui: {
    build: "Bangun",
    staff: "Staf",
    menu: "Menu",
    moreMenu: "Lainnya",
    map: "Peta",
    goals: "Misi",
    perMin: "/mnt",
    served: "tamu",
    statsLabel: "Keuangan warung",
    dockLabel: "Menu utama",
    open: "● BUKA",
    nextGoal: "Misi",
    claim: "Ambil",
    claimReward: "Ambil {amount}",
    closePanel: "Tutup panel",
    lvl: "Lv {n}/{max}",
    saran: "Saran",
    moreInfo: "Detail",
    locked: "🔒",
    owned: "✓ Milik kamu",
    forSale: "Dijual",
    max: "MAKS",
    buildBtn: "Bangun",
    upgradeBtn: "Tingkatkan",
    needs: "Butuh {what}",
    hire: "Rekrut",
    fullTeam: "Tim penuh",
    dismiss: "Kurangi satu",
    dismissed: "Satu {name} diberhentikan. Gajinya tidak ditagih lagi.",
    wagePerDay: "gaji {money}/hari",
    addStoveFirst: "Tambah kompor dulu",
    unlock: "Buka resep",
    improve: "Tingkatkan",
    mastered: "Sempurna",
    buyLand: "Beli tanah",
    buyLotFirst: "Beli lahan {n} dulu",
    lotN: "lahan {n}",
    yourFirstBuilding: "bangunan pertamamu",
    done: "Selesai",
    ready: "Siap!",
    reward: "Hadiah {amount}",
    menuNote: "Resep berlaku di semua cabang. Tiap level menaikkan harga 8%; bintang menaikkan kualitas dan anggaran tamu. Harga Murah, Normal atau Mahal dipilih per cabang: bahan tetap sama, tamu menilai harganya.",
    budgetLine: "Tagihan rata-rata {bill} · anggaran tamu {budget}",
    budgetOver: "Harga di atas anggaran tamu: {pct}% tamu urung datang. Naikkan rating atau suasana, atau jangan naikkan harga dulu.",
    budgetOk: "✅ Harga pas: tagihan {bill}, anggaran tamu {budget}",
    budgetHigh: "⚠️ Harga kemahalan: ±{pct}% tamu urung datang",
    budgetHighHint: "Tagihan {bill} > anggaran tamu {budget}. Naikkan rating atau suasana dulu.",
    sellsFor: "Harga {price} · masak {sec} dtk",
    sellsForHere: "Harga di sini {price} · berikutnya {next}",
    stockLeft: "Stok ±{n} porsi",
    soldOutBadge: "Habis",
    localSpecialty: "Andalan lokal: {dish} +{pct}%",
    localBadge: "Andalan +{pct}%",
    guestsPerMin: "Tamu per menit",
    flowArrivals: "Tamu datang",
    flowSeating: "Tempat duduk",
    flowKitchen: "Dapur",
    flowService: "Pelayanan",
    tipClosed: "Restoranmu masih tutup. {what}.",
    tipArrivals: "Tamu kurang ramai. Bangun parkiran, papan reklame, atau percantik interior.",
    tipSeating: "Meja penuh! Tambah meja di Ruang Makan, Ruang VIP, atau Teras.",
    tipKitchen: "Dapur kewalahan. Rekrut koki, tambah kompor, atau upgrade peralatan.",
    tipService: "Pelayan tidak terkejar. Rekrut pelayan atau bangun ruang staf.",
    addDish: "Tambahkan menu",
    welcomeBack: "Selamat datang kembali, Bos!",
    awayFor: "Stafmu tetap bekerja selama {time} saat kamu pergi.",
    collect: "Ambil",
    collected: "Pendapatan diambil!",
    goalDone: "Misi selesai! Hadiah diterima.",
    upgraded: "{name} ditingkatkan!",
    hired: "{name} baru direkrut!",
    dishImproved: "{name} makin enak!",
    landBought: "Tanah dibeli! Ruangan baru bisa dibangun.",
    branchOpened: "Selamat datang di {name}! Bangun cabang barumu.",
    nowViewing: "Pindah ke {name}",
    language: "Bahasa",
    sound: "Suara",
    legendMine: "Cabangmu",
    legendHere: "Kamu di sini",
    legendOrder: "Urutan buka",
    repLevel: "Lv {n}",
    repPoints: "{pts} / {next} poin",
    repPointsMax: "{pts} poin",
    repUp: "Level Juragan naik! Lv {n} · {title}",
    repTitles: ["Gerobak", "Warung Kaki Lima", "Warung Kampung", "Rumah Makan", "Restoran Keluarga", "Restoran Kota", "Kuliner Legendaris", "Ikon Nusantara"],
    repHint: "Level Juragan naik dari poin: 1 poin tiap Rp1.000 laba bersih, plus misi. Level membuka fitur baru, tidak menaikkan harga.",
    levelTitle: "Level Juragan",
    levelSub: "Lv {n} · {title}",
    levelPoints: "{pts} / {next} poin",
    levelLeft: "{n} poin lagi ke Lv {lv}",
    levelMax: "Level tertinggi: semua gelar sudah terkumpul",
    earnTitle: "Cara dapat poin",
    earnProfit: "Laba bersih: 1 poin tiap Rp1.000, dihitung saat warung tutup",
    earnToday: "Laba hari ini ≈ +{n} poin saat tutup",
    earnTodayNone: "Hari ini belum untung; rugi tidak mengurangi poin",
    earnMissions: "Misi Harian: {a} / {b} / {c} poin (Mudah / Sedang / Sulit)",
    earnGift: "Hadiah harian hari ke-7: +{n} poin",
    earnOffline: "Laba bersih saat kamu pergi juga dihitung",
    perksTitle: "Hadiah level",
    perkTitle: "Gelar baru: {title}",
    perkEra: "Hadiah misi dan harian naik ke Era {n}",
    perkReached: "Tercapai",
    perkAway: "{n} poin lagi",
    perksAll: "Semua level",
    levelNote: "Level tidak menaikkan harga dan tidak memberi uang: ia membuka gelar dan hadiah yang lebih besar.",
    editProfile: "Ubah profil",
    dailyTitle: "Hadiah Harian",
    dailyShort: "Hadiah",
    shopTitle: "Toko Warung",
    leaderboardTitle: "Peringkat",
    statisticsTitle: "Statistik",
    profileTitle: "Selamat datang, calon Juragan!",
    settingsTitle: "Pengaturan",
    accountSection: "Akun",
    guestStatus: "Main sebagai tamu. Progresmu tersimpan di perangkat ini. Masuk dengan Google untuk menyimpannya online dan main di perangkat lain.",
    signedInStatus: "Masuk sebagai {email}. Progresmu tersimpan online.",
    cloudOff: "Login online belum diatur di versi ini. Progres tetap tersimpan di perangkat ini.",
    loginGoogle: "Masuk dengan Google",
    loginOpening: "Membuka Google…",
    loginFailed: "Gagal masuk dengan Google, coba lagi",
    saveNow: "Simpan online sekarang",
    savedOnline: "Tersimpan online",
    saveFailed: "Gagal menyimpan online; progres tetap aman di perangkat ini",
    signOut: "Keluar",
    profileSection: "Profil",
    edit: "Ubah",
    soundOn: "Suara aktif",
    soundOff: "Suara mati",
    musicOn: "Musik aktif",
    musicOff: "Musik mati",
    textSize: "Ukuran teks",
    textNormal: "Normal",
    textLarge: "Besar",
    textXL: "Sangat besar",
    volumeMaster: "Volume utama",
    volumeMusic: "Musik",
    volumeSfx: "Efek suara",
    volumeAmbient: "Suasana & lalu lintas",
    profileEditTitle: "Profil Juragan",
    profileHint: "Beri nama warungmu dan pilih siapa juragannya. Bisa diubah kapan saja.",
    profileName: "Nama warungmu",
    profilePlaceholder: "contoh: Warung Bu Sari",
    profileGender: "Juragannya…",
    genderPria: "Laki-laki",
    genderWanita: "Perempuan",
    honorific: { pria: "Pak", wanita: "Bu" },
    profileStart: "Buka warung!",
    profileTab1: "1. Profil",
    profileTab2: "2. Modal Awal",
    profileNext: "Lanjut →",
    profileBack: "← Kembali",
    start: {
      title: "Mulai dari…",
      noDebt: "Tanpa utang keluarga (modal lebih kecil, mulai lebih pelan)",
      withLoan: "Kas {cash} · utang {loan}, cicilan {installment}/minggu",
      noLoan: "Kas {cash} · tanpa utang",
      modes: {
        rumahan: { name: "Jualan dari rumah", blurb: "Dapur rumah sendiri, tanpa sewa. 2 kursi, kamu memasak." },
        warung: { name: "Warung kecil", blurb: "Kios sewaan di gang Kemang. 4 kursi, kamu memasak." },
        rumahMakan: { name: "Rumah makan sewaan", blurb: "Lebih banyak kursi, alat dan staf. Biaya tetap lebih besar." },
        warisan: { name: "Warisan", blurb: "Toko warisan yang sudah buka, tapi ulasannya campur aduk (±3★)." },
      },
      difficulty: { accessible: "Mudah", recommended: "Disarankan", hard: "Sulit", story: "Tantangan" },
    },
    profileSave: "Simpan",
    profileSaved: "Profil disimpan",
    welcomeOwner: "Selamat datang, {hon} Juragan! {name} siap buka.",
    shopShort: "Toko",
    shopHint: "Semua bisa dicapai gratis. Toko ini cuma mempercepat — beli kalau kamu mau mendukung game ini.",
    shopTest: "MODE UJI — tidak ada uang sungguhan yang dipakai.",
    shopUnavailable: "Pembelian belum tersedia. Main gratis tetap jalan seperti biasa!",
    shopOwned: "Sudah dimiliki ✓",
    shopThanks: "Terima kasih! {name} aktif",
    shopFailed: "Pembelian gagal, coba lagi nanti",
    shopGives: "Dapat {money} sekarang",
    shopItems: {
      starter: { name: "Paket Pemula", desc: "Modal awal sebesar 1 jam pendapatan (min. Rp 100rb). Sekali beli." },
      night_shift: { name: "Shift Malam", desc: "Pendapatan saat kamu tidak main jadi 2×, selamanya." },
      tip_magnet: { name: "Magnet Tip", desc: "Pelanggan meninggalkan tip 2× lebih sering, selamanya." },
      money_bag: { name: "Kantong Rupiah", desc: "Langsung dapat 2 jam pendapatan (min. Rp 250rb)." },
      decor_neon: { name: "Paket Neon", desc: "Furnitur neon dan warna cerah. Murni visual, tidak ada dampak gameplay." },
      decor_retro: { name: "Paket Retro", desc: "Dekorasi retro dan warna hangat. Murni visual, tidak ada dampak gameplay." },
      decor_minimalist: { name: "Paket Minimalis", desc: "Warna netral dan desain bersih. Murni visual, tidak ada dampak gameplay." },
      outfit_batik: { name: "Pakaian Batik", desc: "Lantai batik dan seragam batik. Murni visual, tidak ada dampak gameplay." },
      sign_animated: { name: "Papan Animasi", desc: "Papan warung yang berkilau. Murni visual, tidak ada dampak gameplay." },
    },
    testPayTitle: "Simulasi pembayaran",
    testPayBody: "Ini mode uji: tidak ada uang yang ditarik. Lanjutkan membeli {name} seharga {price}?",
    testPayOk: "Simulasikan bayar",
    cancel: "Batal",
    dailyHint: "Jumlahnya tetap selama seminggu dan makin besar sampai hari ke-7. Minggunya ikut kalender: hadiah hari yang terlewat hangus.",
    dailyMissed: "Terlewat",
    dailyPoints: "+{n} poin",
    dailyDay: "Hari {n}",
    dailyClaim: "Ambil hadiah",
    dailyDone: "Sudah diambil hari ini",
    dailyBack: "Kembali besok untuk hari {n}",
    dailyGot: "Hadiah harian +{money}",
    starUp: "⭐ {name} dapat bintang {n}! Harga ×1,35",
    nextStar: "★ berikutnya di Lv {n}",
    allStars: "Semua bintang terkumpul!",
    mapTitle: "Peta Kota",
    mapHint: "Pilih lokasi untuk membuka cabang atau berkunjung.",
    here: "● Di sini",
    visit: "Kunjungi",
    openBranch: "Buka cabang",
    prices: "harga ×{mult}",
    cityLockedNote: "Buka {n} cabang di {city} untuk membuka kota ini.",
    comingSoon: "Segera hadir",
    cityComingSoonNote: "{city} segera hadir! Sementara itu, kembangkan warungmu di Jakarta.",
    designSoonTitle: "Menu Desain segera hadir",
    soonShort: "Segera",
    designSoonNote: "Hiasan, lantai, dinding dan furnitur untuk menghias warungmu sedang disiapkan. Nantikan ya!",
    branchesHere: "{n}/{total} cabang",
    buildRoom: "Bangun {name}",
    saleSign: "DIJUAL",
    lockedSign: "TERKUNCI",
    billboardTagline: "RASA JUARA, HARGA MERAKYAT",
    mapButton: "Peta",
    visitTitle: "Berkunjung ke {name}, {city}",
    visitOpen: "Belum ada cabangmu di sini. Buka cabang untuk mulai membangun.",
    visitLocked: "{city} masih terkunci. Buka {n} cabang di {prev} dulu.",
    backHome: "Kembali ke cabangku",
    lookAround: "Lihat lokasi",
    needBranchHere: "Buka cabang di {name} dulu untuk membangun di sini.",
    vacantSign: "LOKASI CABANG",
    tapToOpen: "ketuk untuk membuka cabang",
    eventBurnoutTitle: "Staf kelelahan",
    eventBurnoutEffect: "Masak {pct}% lebih lambat",
    eventBurnoutFix: "Istirahatkan bergantian, traktir tim, atau tambah koki.",
    eventBurnoutFixFull: "Dapur sudah penuh: istirahatkan bergantian atau traktir tim.",
    eventBurnoutTight: "Dapur jadi hambatan sekarang.",
    eventBurnoutLoose: "Dapur masih longgar: efeknya kecil.",
    eventBreakTitle: "Koki istirahat bergantian",
    eventBreakFix: "Kelelahan sudah turun; dapur kembali normal setelah istirahat.",
    fatigueTitle: "Koki mulai lelah · {pct}%",
    fatigueFix: "Dapur sibuk terus. Beri istirahat sebelum mereka kelelahan.",
    fatigueWarn: "Koki di {branch} mulai lelah ({pct}%)",
    fatigueLabel: "Lelah dapur",
    actionBreak: "Istirahat 30 dtk",
    actionTreat: "Traktir tim · {cost}",
    eventLeft: "sisa {time}",
    eventStarted: "{title} di {branch}!",
    localSaveFailed: "Gagal menyimpan di perangkat ini. Kami coba lagi otomatis.",
    missionsTitle: "Misi Harian",
    dailyCount: "Selesai hari ini: {n} / {total}",
    dailyBonusHint: "Selesaikan semua: bonus {amount}",
    dailyAllDone: "Semua misi hari ini selesai! Bonus {amount} sudah diterima.",
    dailyTomorrow: "Misi baru besok",
    reroll: "Ganti",
    rerollLabel: "Ganti misi ini (sekali sehari)",
    missionProgress: "{n} / {target}",
    missionClaimed: "Misi harian selesai! +{amount}",
    missionBonus: "Semua misi hari ini selesai! Bonus +{amount}",
    pathTitle: "Jalan Juragan",
    pathStep: "Langkah {n} / {total}",
    pathDone: "Semua langkah Jalan Juragan selesai!",
    walkoutPop: "😠 Kelamaan!",
    cloudLoaded: "Simpanan online yang lebih baru sudah dimuat.",
    missionAt: "{title} di {branch}",
    ratingChip: "★ {r}",
    turnedAwayPop: "🚪 Penuh!",
    soldOutPop: "🚫 {dish} habis",
    challengeGoal: "Layani {n} tamu sebelum ramai selesai, maksimal {w} tamu pergi",
    challengeHint: {
      kitchen: "Dapur akan kewalahan: tambah koki atau alat masak",
      seating: "Kursi akan penuh: tamu antre di pintu",
      service: "Pelayan akan kurang: tambah pelayan",
      arrivals: "Warung siap menampung ramainya",
    },
    challengePick: "Pilih dalam {s} dtk, atau jalan santai (Mudah, hadiah 50%)",
    challengeTierLine: "{n} tamu · maks {w} pergi",
    challengeNeed: "{n} tamu · ≤{w} pergi",
    challengeAuto: "{s} dtk → santai",
    challengeRiskShort: { mudah: "Tanpa risiko", sedang: "Gagal: ★1", sulit: "Taruhan {stake}" },
    challengeRisk: { mudah: "Tanpa risiko", sedang: "Gagal: 1 ulasan ★1", sulit: "Taruhan {stake}; gagal: hilang + 2 ulasan ★1" },
    challengeProgress: "Dilayani {n}/{target} · Pergi {w}/{max}",
    challengeObserve: "Santai",
    challengeWon: "Tantangan berhasil! +{amount}",
    challengeWonStake: "Tantangan berhasil! +{amount}, taruhan kembali",
    challengeLost: "Tantangan gagal, tanpa kerugian.",
    challengeLostCost: "Tantangan gagal: taruhan {stake} hilang, {n} ulasan ★1",
    challengeLostReviews: "Tantangan gagal: {n} ulasan ★1",
    challengeCleared: "Berhasil!",
    nightElectricity: "Listrik malam",
    ratingAbout: "Rating {r} dari {n} ulasan terakhir. Tamu yang menunggu terlalu lama pergi tanpa bayar dan memberi ★1; rating tinggi mendatangkan lebih banyak tamu.",
  },
  facility: {
    kitchen: { name: "Dapur", blurb: "Tiap level menambah kompor. Satu koki per kompor." },
    dining: { name: "Ruang Makan", blurb: "Tiap level menambah satu meja untuk dua orang." },
    tools: { name: "Peralatan Dapur", blurb: "Wajan, oven, dan kulkas lebih baik. Masak +15% lebih cepat per level." },
    interior: { name: "Desain Interior", blurb: "Tanaman, lukisan wayang, dan lampu. Tamu lebih banyak, sabar +4%, dan warung lebih terang di malam hari." },
    restroom: { name: "Toilet", blurb: "Tamu lebih nyaman: kepuasan +2 per level." },
    storage: { name: "Gudang Pendingin", blurb: "Bahan tahan lebih lama: pembusukan berkurang 20% per level." },
    vip: { name: "Ruang VIP", blurb: "Tiap level menambah meja VIP. Tamu VIP bayar 50% lebih." },
    parking: { name: "Area Parkir", blurb: "Lebih banyak pengendara mampir. Tamu +25% per level." },
    terrace: { name: "Teras Taman", blurb: "Tiap level menambah meja di luar ruangan." },
    staffroom: { name: "Ruang Staf", blurb: "Staf istirahat cukup, kerja lebih cepat. Kecepatan +15% per level." },
    office: { name: "Kantor Manajer", blurb: "Batas pendapatan offline +3 jam dan +15% per level." },
    billboard: { name: "Papan Reklame", blurb: "Iklan sekota. Tamu +20% per level." },
    awning: { name: "Kanopi", blurb: "Melindungi teras dari hujan ringan." },
    drainage: { name: "Drainase", blurb: "Mencegah genangan saat hujan lebat." },
    backup_power: { name: "Genset Cadangan", blurb: "Warung tetap buka saat pemadaman." },
    cold_storage: { name: "Gudang Pendingin Tambahan", blurb: "Bahan tidak cepat basi saat panas." },
  },
  lot: { 1: "Lahan Awal", 2: "Lahan Timur", 3: "Halaman Depan", 4: "Lahan Samping" },
  staff: {
    chef: { name: "Koki", desc: "Memasak pesanan. Satu koki per kompor." },
    waiter: { name: "Pelayan", desc: "Mengantar makanan dari dapur ke meja." },
    cleaner: { name: "Pembersih", desc: "Menjaga kebersihan warung dan toilet." },
    manager: { name: "Manajer", desc: "Mengelola operasional dan staf." },
    storekeeper: { name: "Gudang", desc: "Mengelola persediaan bahan makanan." },
    supervisor: { name: "Supervisor", desc: "Memastikan layanan berjalan lancar." },
    marketing: { name: "Marketing", desc: "Menarik lebih banyak tamu lewat promosi." },
  },
  mission: {
    serve: "Layani {n} tamu",
    rush: "Layani {n} tamu saat jam ramai",
    vip: "Layani {n} tamu VIP",
    earn: "Dapatkan {n} dari penjualan",
    sell: "Jual {n} {dish}",
    tips: "Ambil {n} tip dari tamu",
    tipMoney: "Kumpulkan tip senilai {n}",
    upgrade: "Beli {n} bangunan, tanah atau staf",
    cook: "Naikkan level resep {n} kali",
  },
  tier: { mudah: "Mudah", sedang: "Sedang", sulit: "Sulit" },
  goal: {
    hire_waiter: "Rekrut pembantu pertama dan buka warung",
    serve_25: "Layani 25 tamu",
    decor_1: "Percantik warungmu: bangun interior Lv 1",
    dish_star: "Naikkan satu menu ke ★1 (level 5)",
    tables_4: "Perbesar ruang makan jadi 4 meja",
    tools_3: "Tingkatkan peralatan dapur ke level 3",
    lot_2: "Beli Lahan Timur",
    vip_1: "Buka Ruang VIP",
    serve_500: "Layani 500 tamu",
    lot_3: "Beli Halaman Depan",
    branch_2: "Buka cabang kedua lewat Peta",
    parking_1: "Bangun area parkir",
    lot_4: "Beli Lahan Samping",
    office_1: "Bangun kantor manajer",
    city_bandung: "Buka cabang di Bandung",
    branches_6: "Kelola 6 cabang",
    city_yogyakarta: "Buka cabang di Yogyakarta",
    city_surabaya: "Buka cabang di Surabaya",
    city_bali: "Buka cabang di Bali",
    branch_all: "Buka cabang di semua lokasi",
  },
  reason: {
    noBranch: "Cabang belum dibuka",
    needLot: "Beli {lot} dulu",
    maxLevel: "Sudah level maksimal",
    noMoney: "Uangmu belum cukup",
    allLand: "Semua tanah sudah dibeli",
    needStove: "Tambah kompor dulu (tingkatkan dapur)",
    staffFull: "Staf sudah penuh",
    mastered: "Resep sudah sempurna",
    alreadyOpen: "Cabang sudah dibuka",
    cityLocked: "Buka 2 cabang di {city} dulu",
    comingSoon: "Kota ini segera hadir",
    unknownGoal: "Misi tidak dikenal",
    claimed: "Hadiah sudah diambil",
    notDone: "Misi belum selesai",
    dailyTaken: "Hadiah hari ini sudah diambil",
    nameShort: "Nama warung minimal 2 huruf",
    nameLong: "Nama warung maksimal 24 huruf",
    noGender: "Pilih juragannya dulu",
    repLow: "Butuh reputasi lebih tinggi",
    styleLocked: "Beli dulu gaya ini",
    badSpot: "Tidak bisa ditaruh di situ",
    noItem: "Barang itu tidak ada",
    rerollUsed: "Ganti misi sudah dipakai hari ini",
    notTired: "Koki belum lelah",
    onBreak: "Koki sedang istirahat",
    treated: "Tim sudah ditraktir",
    lastStaff: "Warung butuh minimal satu orang di posisi ini",
    noLoan: "Tidak ada pinjaman",
    recovery: "Mode Pemulihan: belanja dikunci sampai kas pulih",
    notInRecovery: "Pinjaman darurat hanya ada saat Mode Pemulihan",
    campaignRunning: "Masih ada promosi yang berjalan di sini",
    menuFull: "Slot menu penuh: keluarkan satu menu dulu, atau naikkan level dapur",
    menuLast: "Menu butuh minimal satu hidangan",
    rescueUsed: "Pinjaman darurat sudah dipakai di pemulihan ini",
    keepOne: "Warung butuh minimal satu, atau koki kehilangan kompor",
    loanActive: "Sudah ada pinjaman online yang masih berjalan",
    bankIneligible: "Belum memenuhi syarat Kredit Usaha",
  },
  missing: {
    kitchen: "Bangun dapur",
    dining: "Bangun ruang makan",
    chef: "Rekrut koki",
    waiter: "Rekrut pelayan",
  },
  city: {
    jakarta: "Ibu kota yang tak pernah tidur",
    bandung: "Kota kembang yang sejuk",
    yogyakarta: "Kota budaya dan pelajar",
    surabaya: "Kota pahlawan di tepi selat",
    bali: "Pulau dewata",
  },
  loc: {
    kemang: "Kawasan hijau dengan kafe dan kali kecil",
    monas: "Taman Medan Merdeka dan tugu nasional",
    kotatua: "Alun-alun kolonial, sepeda ontel, dan gedung tua",
    ancol: "Pantai, bianglala, dan angin laut",
    dago: "Kafe di lereng bukit berhutan pinus",
    braga: "Jalan art deco dan galeri lukisan",
    lembang: "Kebun teh di kaki gunung berapi",
    malioboro: "Jalan legendaris penuh becak dan andong",
    kraton: "Istana Sultan dengan pendopo joglo",
    prambanan: "Candi megah di tengah sawah",
    tunjungan: "Pusat kota dengan gedung tinggi dan tugu pahlawan",
    perak: "Pelabuhan sibuk dengan kapal dan peti kemas",
    kenjeran: "Pantai timur dengan jembatan panjang ke Madura",
    seminyak: "Pantai senja dan klub tepi laut",
    ubud: "Sawah terasering dan pura di tengah hutan",
    uluwatu: "Tebing tinggi dan pura di atas laut",
  },
  calendar: {
    weekday: ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"],
    weekdayShort: ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"],
    month: ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"],
    phase: { pagi: "Pagi", siang: "Siang", sore: "Sore", malam: "Malam", larut: "Larut", tutup: "Tutup" },
    season: { hujan: "Musim hujan", kemarau: "Musim kemarau" },
    chip: "{wd} · {time} · {phase}",
    chipLabel: "Jam dan kalender: {wd} {time}, {phase}. Buka kalender",
    title: "Kalender",
    date: "{weekday}, {date} {month} · Tahun {year}",
    dayN: "Hari ke-{n}",
    today: "Hari ini",
    thisWeek: "Pekan ini",
    monthTitle: "{month} · Tahun {year}",
    timeline: "Jadwal hari ini",
    now: "Sekarang",
    noRush: "Tidak ada keramaian khusus",
    everyDay: "Setiap hari: {list}",
    about: "1 detik = 2 menit di warung. Jam berhenti saat game ditutup, jadi akhir pekan tidak terlewat.",
    closedTitle: "Warung tutup · {weekday}, hari ke-{n} selesai",
    summary: "{served} tamu · {money} · {walkouts} pergi",
    reopen: "Buka lagi 06:00",
    special: { newYear: "Tahun Baru", independence: "Hari Kemerdekaan" },
    weather: {
      cerah: "Cerah, panas",
      berawan: "Berawan",
      hujan_ringan: "Hujan ringan",
      hujan_deras: "Hujan deras",
      badai: "Badai petir",
      gelombang_panas: "Gelombang panas",
      banjir: "Banjir lokal",
    },
    effectGuests: "tamu {pct}",
    effectDrinks: "minuman es ×{x}",
    effectNone: "tanpa efek",
    weatherToday: "Cuaca hari ini: {weather} · {effect}",
    besok: "Besok: {weather} · {effect}",
    counterTip: "Saran persiapan besok: {list}",
    counters: { awning: "Kanopi", indoor_seating: "Kursi indoor", backup_power: "Genset cadangan", cold_storage: "Pendingin tambahan", drainage: "Drainase" },
    forecastNote: "Perkiraan, {pct}% tepat",
    secToday: "Hasil hari ini",
    secReview: "Penilaian shift",
    secTomorrow: "Persiapan besok",
    starsLabel: "Bintang shift",
    starsWhy: { all: "Shift sempurna!", walkouts: "Tamu pergi lebih dari 8%", satisfaction: "Kepuasan tamu di bawah 75" },
    starsPoints: "+{points} poin Juragan",
    startNow: "Lanjut",
    rest: "Istirahat",
    resting: "Jam berhenti. Ketuk Lanjut kalau sudah siap.",
    soldOut: "🚫 Habis hari ini: {list}",
    restock: "🧺 Bahan untuk besok sudah dipesan: {money}",
  },
  market: {
    row: "👥 Sekarang: {list}",
    open: "Pasar",
    title: "Tamu di sini",
    sub: "Siapa yang datang tiap waktu, dan apa yang mereka pilih",
    type: {
      ojek: "Ojek & komuter",
      office: "Pekerja kantor",
      student: "Pelajar",
      family: "Keluarga",
      tourist: "Turis",
      vip: "Tamu VIP",
      foodie: "Pecinta kuliner",
      begadang: "Begadang",
      delivery: "Pesan antar",
    },
    likes: { rice: "nasi", noodles: "mie", drinks: "minuman", soups: "berkuah", snacks: "camilan", premium: "premium", specialty: "khas daerah" },
    line: "{pct}% · suka {likes} · di sini paling pilih {dish}",
    hint: "Spanduk menarik lebih banyak pelajar dan ojek. Menu yang cocok dengan tamu tiap waktu laku lebih banyak.",
  },
  menuBoard: {
    slots: "🍽️ Menu di sini: {n}/{slots} slot",
    focus: " · slot kosong: masak +{pct}%",
    special: "⭐ Spesial: {dish} (+20% dipilih tamu)",
    noSpecial: "⭐ Belum ada menu spesial",
    onMenu: "Di menu ✓",
    addToMenu: "Masukkan ke menu",
    full: "Slot menu penuh",
    makeSpecial: "⭐ Jadikan spesial",
    isSpecial: "⭐ Spesial",
    role: { andalan: "Andalan", pelengkap: "Pelengkap", untung: "Pencetak untung", cepat: "Cepat saji", penarik: "Penarik", musiman: "Musiman" },
    paketRow: "🍱 Paket ({n}/{slots}): {list}",
    paketNone: "🍱 Belum ada menu paket (−10% hemat, +60% tambah minum)",
    paketOpen: "Atur paket",
    paketTitle: "Paket menu",
    paketSub: "Pasangkan makanan + minuman (−10% total · pasangan klasik +5 puas)",
    paketFavorite: "★ Favorit",
    paketRemove: "Hapus",
    paketAdd: "Pasangkan",
    paketEmpty: "Aktifkan minimal 1 makanan dan 1 minuman di menu cabang untuk membuat paket.",
    opsTitle: "Operasional harian",
    tilePaket: "Paket menu",
    tileOrder: "Stok bahan",
    tileMarket: "Info tamu",
    tilePromo: "Promosi",
    paketShort: "{n}/{slots} aktif",
    tileNone: "Belum aktif",
    secActive: "Di menu sekarang",
    secBench: "Cadangan (di luar menu)",
    secLocked: "Resep belum dibuka",
    tabDishes: "🍽️ Hidangan",
    tabOps: "📋 Operasional",
    group: { star: "Laris & untung", workhorse: "Laris tapi tipis", puzzle: "Untung tapi sepi", dog: "Sepi & tipis" },
    tip: { star: "pertahankan mutunya", workhorse: "naikkan harga atau hemat bahan", puzzle: "jadikan spesial atau promosikan", dog: "keluarkan dari menu" },
    line: "🍽️ {group}: {dishes}",
    open: "Laporan menu",
    title: "Laporan menu",
    sub: "Hari ke-{n} di cabang ini",
    row: "{n} porsi · untung {money}",
    soldOutBusy: "{dish} habis karena laris",
    soldOutShort: "{dish} habis karena stok kurang",
    empty: "Belum ada yang terjual.",
  },
  campaign: {
    title: "Promosi",
    sub: "Datangkan lebih banyak tamu",
    name: { spanduk: "Spanduk & brosur", promo_medsos: "Promo medsos" },
    note: { spanduk: "+15% tamu · 1 hari", promo_medsos: "+25% tamu · 2 hari · kadang viral" },
    forecast: "≈ +{low}–{high} tamu",
    warn: "⚠ Warung bakal penuh: ±{n} tamu sehari tak terlayani (antre, pergi)",
    repeat: "Diulang terlalu cepat: efeknya setengah",
    launch: "Pasang · {money}",
    running: "📣 {name} sampai hari ke-{day}",
    none: "📣 Belum ada promosi",
    open: "Promosi",
    viral: "🔥 {name} viral hari ini!",
    report: "📣 {name} selesai: +{guests} tamu, hasil {money} setelah biaya",
    tomorrow: "📣 Besok: {name}",
    stop: "Hentikan promosi",
    rules: "Satu promosi per cabang. Promosi berhenti saat game ditutup.",
  },
  order: {
    title: "Pesanan bahan",
    sub: "Dipesan tiap malam, datang besok pagi",
    howMuch: "Berapa banyak",
    fromWho: "Dari mana",
    level: {
      hemat: { name: "Hemat", note: "pas perkiraan, bisa habis" },
      seimbang: { name: "Seimbang", note: "+15% cadangan" },
      aman: { name: "Aman", note: "+35%, jarang habis" },
    },
    supplier: {
      agen: { name: "Agen Pak Joko", note: "harga biasa · datang 06:00 · selalu tepat · min. Rp50rb" },
      pasar: { name: "Pasar", note: "−15% · harga naik-turun ±8% · 1 dari 10 telat 2 jam" },
    },
    cost: "≈ {money}",
    tonight: "Pesanan malam ini: {money}. Ganti pilihan = pesanan diganti.",
    note: "Kalau tidak diatur, pilihan terakhir dipakai lagi.",
    forecast: "Perkiraan besok: ±{n} porsi (dari penjualan nyata dan cuaca)",
    row: "🧺 Bahan besok: {level} · {supplier} · {money}",
    open: "Atur",
    emergency: "Beli darurat · {money}",
  },
  crew: {
    choose: "Pilih calon",
    pickTitle: "Pilih {role}",
    pickSub: "Tiga calon, berganti tiap hari",
    stat: { speed: "Gesit", skill: "Terampil", stamina: "Tahan" },
    trait: {
      cekatan: { name: "Cekatan", note: "+15% lebih cepat" },
      ramah: { name: "Ramah", note: "tip +30%" },
      teliti: { name: "Teliti", note: "salah masak -50%" },
      kuat: { name: "Kuat", note: "stamina +50%" },
      kalem: { name: "Kalem", note: "sabar saat ramai" },
      pelupa: { name: "Pelupa", note: "sering salah, gaji -20%" },
      none: { name: "Biasa", note: "tanpa sifat" },
    },
    wageDay: "gaji {money}/hari",
    empty: "Calon hari ini sudah habis. Besok datang yang baru.",
    joined: "{name} bergabung sebagai {role}!",
    released: "{name} diberhentikan. Gajinya tidak ditagih lagi.",
    lv: "Lv {n}",
    stamina: "Stamina",
    tired: "Lelah",
    release: "Lepas",
    keepOne: "Sisakan satu",
    rosterNote: "Stamina habis saat bekerja terus, pulih saat longgar. Yang lelah bekerja 30% lebih lambat.",
  },
  rush: {
    malam_minggu: { title: "Malam Minggu", blurb: "Anak muda nongkrong di kafe, ramai sampai larut!" },
    makan_siang: { title: "Jam makan siang kantor", blurb: "Karyawan kantor berbondong-bondong cari makan siang." },
    rombongan_turis: { title: "Rombongan turis", blurb: "Bus wisata berhenti, satu rombongan turun sekaligus!" },
    libur_akhir_pekan: { title: "Libur akhir pekan", blurb: "Keluarga memadati pantai, semua lapar habis main." },
    sarapan_kilat: { title: "Sarapan kilat", blurb: "Orang berangkat kerja mampir sarapan, semua buru-buru!" },
    car_free_day: { title: "Car Free Day", blurb: "Jalan ditutup, pelari dan pesepeda mampir cari minum!" },
    pulang_sekolah: { title: "Jam pulang sekolah", blurb: "Anak sekolah menyerbu jajanan sepulang kelas." },
    keluarga_besar: { title: "Keluarga besar", blurb: "Rombongan keluarga datang makan malam bersama!" },
  },
  t2Phase2: {
    prepWindow: {
      title: "Persiapan",
      phaseLabel: "Fase: {phase}",
      timeLeft: "Sisa: {time}",
      skip: "Lewati {time}",
      weather: "Cuaca",
      guestMix: "Campuran Tamu",
      guests: "Tamu",
      suggested: "Disarankan",
      focus: "Fokus",
      special: "Spesial",
      lateOpen: "Buka telat",
      order: "Beli Bahan",
      marketing: "Pemasaran",
      events: "Acara",
      none: "Tidak ada",
      nextDay: "Besok",
      qty: "{n} porsi",
      budget: "Anggaran: {money}",
      tier: "Tier {n}",
      total: "{count} pesanan",
      phase: { pagi: "Pagi", siang: "Siang", sore: "Sore", malam: "Malam", larut: "Larut", tutup: "Tutup" },
    },
    shiftReport: {
      title: "Laporan",
      stars: "Bintang",
      starsDesc: "3 bintang: pelayanan hebat, 2 bintang: baik, 1 bintang: perlu perbaikan",
      statement: "Laporan Harian",
      menuReport: "Laporan Menu",
      popularity: "Popularitas",
      popularityDesc: "Dish popularity and suggestions based on guest behavior",
      warnings: "Peringatan",
      noWarnings: "Tidak ada peringatan",
    },
    marketPanel: {
      title: "Pasar",
      guestMix: "Campuran Tamu",
      phase: "Fase",
      share: "Saham",
      rival: "Rival",
      advantage: {
        higher: "Lebih baik",
        equal: "Sama",
        lower: "Lebih buruk",
      },
    },
    weather: {
      title: "Cuaca",
      cerah: "Cerah / Panas",
      berawan: "Berawan",
      hujanRingan: "Hujan Ringan",
      hujanDeras: "Hujan Deras",
      badai: "Badai Petir",
      gelombangPanas: "Gelombang Panas",
      banjir: "Banjir Lokal",
      forecast: "Prakiraan",
      accurate: "Akurat",
      inaccurate: "Tidak akurat",
      effects: "Efek",
      arrivals: "Kedatangan",
      coldDrinks: "Minuman Dingin",
      takeaway: "Bawa Pulang",
      terrace: "Teras",
      powerCut: "Padam Listrik",
      spoilage: "Kadaluarsa",
      counter: "Pengaman",
      awning: "Tenda",
      indoor: "Indoor",
      backupPower: "Power Cadangan",
      coldStorage: "Penyimpanan Dingin",
    },
    campaigns: {
      spanduk: "Spanduk",
      spandukDesc: "Visibilitas naik +15%, tamu ojek & mahasiswa +30%",
      promoMedsos: "Promo Medsos",
      promoMedsosDesc: "Kedatangan naik +25%, mahasiswa +25%, 5% peluang viral",
      promoPembukaan: "Promo Pembukaan",
      promoPembukaanDesc: "Harga -15%, konversi tamu pertama +35%",
      startCampaign: "Mulai Kampanye",
      forecast: "Prakiraan",
      cost: "Biaya",
      extraGuests: "Tamu Tambahan",
      capacityWarning: "Peringatan Kapasitas",
      viralPotential: "Potensi Viral",
    },
    suppliers: {
      title: "Pemasok",
      pasar: "Pasar Tradisional",
      pasarDesc: "Harga 15% lebih murah, fluktuasi tinggi, 90% keandalan",
      agen: "Agen / Grosir",
      agenDesc: "Harga normal, 100% keandalan, pengiriman besok",
      darurat: "Darurat",
      daruratDesc: "Harga 60% lebih mahal, pengiriman seketika",
      order: "Beli",
      qty: "Jumlah",
      price: "Harga",
      cost: "Biaya",
      expected: "Perkiraan",
      delivery: "Pengiriman",
      sameDay: "Hari ini",
      nextDay: "Besok",
      reliability: "Keandalan",
      minOrder: "Min. Pesanan",
      noMinOrder: "Tidak ada",
      orderPlaced: "Pesanan ditempatkan",
      pending: "Menunggu",
      delivered: "Terkirim",
      late: "Terlambat",
    },
    ingredients: {
      title: "Bahan",
      stock: "Stok",
      batches: "Batch",
      expiry: "Kadaluarsa",
      quality: "Kualitas",
      unused: "Belum dipakai",
      expired: "Kadaluarsa",
      lowStock: "Stok rendah",
      outOfStock: "Habis",
      reorder: "Pesan Ulang",
      recommended: "Direkomendasikan",
      cost: "Biaya",
      projected: "Perkiraan",
      stockoutPolicy: "Kebijakan Habis",
      stopSelling: "Berhenti jual",
      emergencyBuy: "Beli darurat",
      substitute: "Ganti bahan",
      limit: "Batasi porsi",
    },
  },
  board: {
    tabs: { lifetime: "Terkaya", speed: "Tercepat Lv 10", weekly: "Minggu ini" },
    casual: "Papan santai: skor dari perangkat pemain, belum diverifikasi server.",
    about: {
      lifetime: "Total pendapatan sepanjang masa.",
      speed: "Waktu tersingkat sampai mencapai Lv 10.",
      weekly: "Pendapatan minggu ini.",
    },
    loading: "Memuat peringkat…",
    empty: "Belum ada yang masuk papan ini. Jadilah yang pertama!",
    offline: "Peringkat online belum aktif di versi ini.",
    guest: "Masuk dengan Google agar peringkatmu ikut di semua perangkat.",
    you: "Kamu",
    yourRank: "Peringkatmu",
    weeklySoon: "Papan mingguan segera hadir. Sementara itu, kejar papan Terkaya!",
  },
  stats: {
    hint: "Catatan perjalanan warungmu.",
    served: "Tamu dilayani",
    earned: "Total pendapatan",
    tips: "Tip terkumpul",
    playTime: "Waktu bermain",
    bestSeller: "Menu terlaris",
    mastered: "Menu bintang 5",
    busiest: "Jam tersibuk",
    fastest: "Pesanan tercepat",
    byHour: "Pesanan per jam",
    byHourEmpty: "Belum ada pesanan tercatat.",
    chartLabel: "Pesanan per jam. Paling ramai pukul {hour}.",
    sales: "Penjualan menu",
    salesEmpty: "Belum ada menu terjual.",
    orders: "{n} pesanan",
    sold: "{n} terjual",
    dishes: "{n} menu",
    seconds: "{n} dtk",
  },
  books: {
    title: "Laporan harian",
    hint: "Penjualan bukan laba: bahan dipotong tiap pesanan, gaji, sewa, listrik dan kebersihan ditagih saat warung tutup pukul 02:00.",
    today: "Hari ini",
    dayN: "Hari ke-{n}",
    gross: "Penjualan",
    cogs: "Bahan (HPP)",
    tips: "Tip",
    wages: "Gaji",
    rent: "Sewa",
    utilities: "Listrik, air & gas",
    cleaning: "Kebersihan",
    fees: "Biaya QRIS",
    permits: "Izin & pajak (perkiraan)",
    maintenance: "Perawatan peralatan",
    net: "Laba bersih",
    none: "Laporan pertama keluar saat warung tutup pukul 02:00.",
    byBranch: "Laba bersih per cabang",
    closedProfit: "Tutup buku hari ke-{n}: laba bersih {money}",
    closedLoss: "Tutup buku hari ke-{n}: rugi {money}",
    offlineHint: "Ini laba bersih: penjualan dikurangi bahan, gaji, sewa dan listrik. Tanpa kamu, warung bekerja lebih pelan dan ada batas jamnya.",
    offlineLine: "{time} · efisiensi {pct}%",
    offlineCosts: "Bahan & biaya",
    offlineNone: "Biaya lebih besar dari penjualan, jadi warung tidak untung selama kamu pergi. Kurangi staf yang menganggur atau tarik lebih banyak tamu.",
    offlineBoost: "Shift Malam ×{mult}",
    offlineSoldOut: "Habis stok: {list}",
    offlineOk: "Mengerti",
    repay: "Lunasi",
    loanPaid: "Cicilan utang keluarga {money} dibayar. Sisa {left}.",
    loanDelayed: "Kas kurang, cicilan {money} ditunda seminggu.",
    loanRepaid: "Utang keluarga lunas!",
    reserveWarn: "Memakai cadangan modal kerja: sisa kas di bawah biaya 2 hari",
    shiftStarsRep: "Bintang: {points} poin",
  },
  coach: {
    tips: {
      build: "Ini batas warungmu hari ini. Ketuk untuk langsung ke kartu ★ Saran: pembelian yang paling menambah tamu.",
      staff: "Bilah merah adalah yang membatasi tamumu. Kalau Pelayanan atau Dapur yang merah, rekrut di kartu bawah.",
      menu: "Atur harga tiap menu: 🙂 Murah menarik lebih banyak tamu, 🤩 Mahal untung lebih per porsi. Ikuti lencana \"paling untung\".",
      goals: "Selesaikan misi harian untuk uang dan poin Juragan. Lima misi baru setiap hari.",
      finance: "Laba hari ini = penjualan dikurangi Bahan, Gaji, Sewa dan lainnya. Hijau untung, merah rugi.",
      level: "Laba dan misi menaikkan level. Hadiah level berikutnya ada di daftar ini.",
      weather: "Cuaca buruk mengurangi tamu. Beli Kanopi untuk teras tetap pakai saat hujan ringan, atau Kursi Indoor untuk perlindungan penuh.",
      campaign: "Kampanye promosi menarik lebih banyak tamu tipe tertentu. Lihat ramalan tamu untuk memilih kampanye yang tepat.",
      order: "Atur jumlah stok (Hemat/Seimbang/Aman) dan pemasok (Agen tepat waktu vs Pasar lebih murah).",
      report: "Laporan menu mengelompokkan hidangan dari paling laris & untung sampai yang perlu dievaluasi.",
    },
    ok: "Oke",
    skipAll: "Lewati semua",
    guide: "Panduan",
    guideHint: "Kata-kata yang sering muncul, dan petunjuk untuk pemain baru.",
    glossaryTitle: "Kamus",
    glossary: [
      { term: "Laba", def: "Uang yang tersisa: penjualan dikurangi semua biaya." },
      { term: "Bahan", def: "Biaya bahan masakan, dibayar tiap porsi terjual." },
      { term: "Gaji", def: "Bayaran koki dan pelayan setiap hari." },
      { term: "Sewa", def: "Biaya tempat setiap hari: lahan dan kursi." },
      { term: "Lainnya", def: "Listrik, air, gas, perawatan dan kebersihan." },
      { term: "Tamu/hari", def: "Berapa tamu yang dilayani warungmu dalam sehari." },
      { term: "Batas", def: "Hal yang paling menahan jumlah tamumu: kursi, dapur, pelayan, tamu datang atau harga." },
      { term: "★ Saran", def: "Pembelian yang paling menambah tamu hari ini." },
      { term: "Poin Juragan", def: "Dari laba dan misi; menaikkan level Juragan." },
    ],
    replay: "Tampilkan petunjuk lagi",
    replayDone: "Petunjuk akan muncul lagi di tiap panel",
  },
  explain: {
    limitPrice: "Harga di atas anggaran tamu ({bill} vs {budget}): {pct}% tamu urung datang. Saran: naikkan rating atau suasana, atau tahan dulu upgrade resep.",
    limitArrivals: "Batasnya tamu yang datang: {n} tamu/mnt. Saran: naikkan rating, interior, parkir atau papan reklame.",
    limitSeating: "Kursi penuh: {seats} kursi melayani {n} tamu/mnt. Saran: tambah meja.",
    limitKitchen: "Dapur memperlambat: {chefs} koki, rata-rata masak {sec} dtk. Saran: tambah koki, kompor atau alat dapur.",
    limitService: "Pelayan tidak terkejar: {waiters} pelayan untuk {n} tamu/mnt. Saran: rekrut pelayan.",
    limitMissing: "Warung belum buka: masih butuh {what}.",
    limitShort: { price: "💸 Kemahalan", arrivals: "🚶 Kurang tamu", seating: "🪑 Kursi penuh", kitchen: "🍳 Dapur sibuk", service: "🛎️ Pelayan kewalahan", missing: "🔒 Belum buka", paused: "⏸️ Tutup sementara" },
    limitPaused: "Cabang ini tutup sementara: buka lagi lewat peringatan kas.",
    preview: "Sesudahnya: tamu/hari {g0} → {g1} · laba/hari {delta}",
    previewNeck: "hambatan {from} → {to}",
    effectGuests: "+{n} tamu/hari",
    effectProfit: "+{money}/hari",
    effectNone: "tidak menambah tamu",
    necks: { arrivals: "tamu datang", seating: "kursi", kitchen: "dapur", service: "pelayan", closed: "tutup" },
    tiers: { murah: "Murah", normal: "Normal", mahal: "Mahal" },
    tierProfit: "Laba/hari di cabang ini: Murah {murah} · Normal {normal} · Mahal {mahal}",
    tierBest: "paling untung",
    tierGroup: "Harga {dish}",
    forecastHint: "Bahan, lembur dan kebersihan ikut jumlah tamu dan dipotong dari penjualan.",
    estimate: "Perkiraan (hari penuh)",
    gap: {
      partDay: "Warung buka sebagian hari saja.",
      walkouts: "{n} tamu pergi tanpa bayar.",
      busier: "Lebih baik dari perkiraan: hari lebih ramai dari rata-rata, atau warung diubah di tengah hari (perkiraan memakai susunan saat tutup).",
      quieter: "Lebih buruk dari perkiraan: hari lebih sepi dari rata-rata, atau warung diubah di tengah hari (perkiraan memakai susunan saat tutup).",
    },
  },
  finance: {
    title: "Keuangan menipis",
    recoveryTitle: "Mode Pemulihan",
    status: "Kas {cash} · biaya tetap {fixed}/hari · cukup untuk {days} hari",
    locked: "Belanja dikunci sampai kas cukup untuk biaya satu hari. Progres dan warungmu aman; tidak ada yang dihapus.",
    lowNote: "Kas tinggal sedikit. Potong biaya sekarang sebelum minus.",
    biggest: "Biaya terbesar per hari",
    plan: "Saran langkah",
    none: "Belum ada saran: biarkan warung berjualan dulu.",
    pauseAct: "Tutup {branch} sementara · hemat {money}/hari",
    dismissAct: "Berhentikan 1 {role} di {branch} · hemat {money}/hari",
    sellAct: "Jual {facility} di {branch} · +{money}",
    supplierAct: "Pindah ke Pasar di {branch} · hemat ~{money}/hari",
    shrinkMenuAct: "Keluarkan {dish} di {branch} · +{money}/hari",
    stopCampaignAct: "Hentikan {name} di {branch}",
    bankLoanAct: "Ajukan Kredit Usaha (batas {limit}) · cair besok 06:00",
    rescueAct: "Pinjaman darurat {money} · total bayar {total} dalam 4 minggu",
    branches: "Cabang",
    pause: "Tutup sementara",
    reopen: "Buka lagi",
    closedNow: "tutup sementara",
    lastOpenWarn: "{name} satu-satunya cabang yang buka. Kalau ditutup, semua pemasukan berhenti, tapi sewa dan perawatan tetap dibayar.",
    lastOpenConfirm: "Ya, tutup",
    alertRecovery: "Mode Pemulihan",
    alertLow: "Kas menipis",
    alertPaused: "Ada cabang tutup",
    started: "Kas minus: Mode Pemulihan dimulai. Buka saran langkahnya.",
    ended: "Kas pulih! Belanja dibuka lagi.",
    sell: "Jual · +{money}",
    sold: "{name} dijual: +{money}",
    pausedTip: "Cabang ini tutup sementara: tanpa tamu dan gaji; sewa dan perawatan tetap jalan.",
    money: {
      title: "Keuangan",
      open: "Buka keuangan",
      chipToday: "hari ini",
      today: "Laba hari ini",
      profit: "Laba",
      yesterday: "Kemarin",
      firstDay: "Hari pertama",
      where: "Ke mana uang penjualan hari ini",
      parts: {
        cogs: "Bahan",
        waste: "Bahan basi",
        marketing: "Promosi",
        wages: "Gaji",
        rent: "Sewa",
        other: "Lainnya",
        profit: "Laba",
        net: "Laba",
      },
      noSales: "Belum ada penjualan hari ini",
      assets: "Aset",
      cash: "Kas",
      debt: "Utang",
      noDebt: "Tanpa utang",
      safe: "Aman dipakai: {money}",
      week: "Minggu depan",
      weekLine: "Biaya tetap ~{fixed}",
      loanLine: "Cicilan {money} · sisa {left}",
      applyLoan: "Ajukan Pinjaman",
      loanTitle: "Pinjaman Darurat",
      loanSub: "Pinjaman cepat untuk modal kerja",
      loanAmount: "diterima sekarang",
      loanTerms: "Dicicil",
      loanWeekly: "per minggu",
      loanTotal: "Total dibayar",
      loanNote: "Cicilan otomatis tiap Minggu malam. Satu pinjaman darurat per episode.",
      loanConfirm: "Ambil Pinjaman",
      loanReceived: "Pinjaman diterima",
      noLoanAvailable: "Tidak ada pinjaman tersedia saat ini",
      details: "Rincian",
      warnTitle: "Perlu perhatian",
      loansMenu: "Pinjaman",
      loansHead: "Pinjaman",
      loansSub: "Total utang berjalan: {money}",
      loansSubFree: "Bebas utang",
      bankTabSubOk: "Bunga {pct}% · besok 06:00",
      bankTabSubLocked: "🔒 {n}/5 syarat",
      onlineTabSub: "Cair sekarang · 1%/hari",
      onlineTabBusy: "1 aktif berjalan",
      bankProgress: "Syarat Kredit Usaha ({n}/5 terpenuhi)",
      sumReceive: "Kamu terima",
      sumPay: "Cicilan",
      sumTotal: "Total kembali",
      whenNow: "Sekarang",
      whenTomorrow: "Besok 06:00",
      perWeekShort: "/ minggu",
      perDayShort: "/ hari",
      submitLoanAmt: "Ajukan · Terima {money}",
      yourLoans: "Utangmu",
      noActiveLoans: "Tidak ada utang aktif.",
      applySection: "Ajukan pinjaman",
      lenderName: { family: "Pinjaman Keluarga", bank: "Kredit Usaha (Bank)", online: "Pinjaman Online", rescue: "Pinjaman Darurat" },
      lenderTag: { bank: "Murah, cair besok 06:00", online: "Cair sekarang, mahal" },
      lenderBtn: "Pilih",
      bankPending: "Menunggu cair besok 06:00",
      cancelPending: "Batalkan",
      scheduleWeekly: "tiap Minggu 02:00",
      scheduleDaily: "tiap hari 02:00",
      nextPay: "Cicilan {money} ({when}) · sisa {left}",
      overdueLine: "Tunggakan {money} (+denda {fee})",
      bankChecks: {
        minDays: "Warung buka ≥ 14 hari ({n}/14)",
        profit: "Rata-rata laba 7 hari terakhir positif ({money})",
        noLate: "Tidak ada keterlambatan bank 14 hari terakhir",
        notRecovery: "Tidak sedang Mode Pemulihan",
        noOther: "Tidak ada Kredit Usaha aktif",
        limitLine: "Batas kredit: {money}",
      },
      onlineWarnRecovery: "Peringatan Mode Pemulihan: bunga harian memperberat pemulihan.",
      onlineBusy: "Lunasi pinjaman online aktif terlebih dahulu.",
      formAmount: "Nominal",
      formTenor: "Tenor",
      weeksUnit: "{n} minggu",
      daysUnit: "{n} hari",
      summaryReceiveNow: "Diterima sekarang",
      summaryReceiveTomorrow: "Diterima besok 06:00",
      summaryTotal: "Total dibayar",
      summaryEachWeek: "Cicilan {money} / minggu",
      summaryEachDay: "Cicilan {money} / hari",
      summaryRateBank: "Bunga flat {pct}% per 4 minggu",
      summaryRateOnline: "Biaya awal 3% + bunga 1%/hari",
      summaryWorstBank: "Kalau telat: tetap ditarik saat Minggu (kas bisa minus) & bank dikunci 14 hari (+1% bunga berikutnya).",
      summaryWorstOnline: "Kalau telat: denda 0,5%/hari dari tunggakan (total bunga+denda maks. {cap}).",
      submitLoan: "Ajukan",
      loanAppliedOnline: "Pinjaman online cair ke kas!",
      loanAppliedBank: "Kredit Usaha disetujui! Cair besok pukul 06:00.",
      loanCancelled: "Pengajuan Kredit Usaha dibatalkan.",
    },
  },
  design: {
    title: "Desain",
    hint: "Buat warungmu beda dari yang lain: lantai, dinding, perabot, tata letak dan hiasan.",
    enter: "Mulai renovasi",
    done: "Selesai",
    renovating: "Renovasi — warung tutup sebentar",
    room: { kitchen: "Dapur", dining: "Ruang Makan", vip: "Ruang VIP", terrace: "Teras", garden: "Taman" },
    tab: { floor: "Lantai", wall: "Dinding", furniture: "Perabot", finish: "Kompor", layout: "Tata letak", decor: "Hiasan", signature: "Tanda Tangan" },
    buy: "Beli",
    use: "Pakai",
    inUse: "Dipakai",
    needRep: "Reputasi Lv {n}",
    ambience: "Suasana",
    ambienceBonus: "+{pct}% harga menu",
    charm: "{n} poin pesona",
    reset: "Tata ulang",
    tapTable: "Ketuk meja, lalu ketuk tempat barunya di barisnya.",
    tapStove: "Ketuk kompor, lalu ketuk tempat barunya di dinding dapur.",
    tapPlace: "Ketuk lantai untuk menaruh {name}.",
    tapDecor: "Ketuk hiasan yang sudah ada untuk memindah atau mengambilnya (uang kembali 50%).",
    picked: "{name} dipilih",
    takeBack: "Ambil kembali",
    tableName: "Meja",
    stoveName: "Kompor",
    placed: "{name} ditaruh",
    removed: "{name} diambil · +{money}",
    moved: "Dipindah",
    noTables: "Bangun ruangan ini dulu.",
    onlyOutdoor: "Untuk teras dan taman",
    onlyIndoor: "Untuk dalam ruangan",
    spot: {
      row: "Meja hanya bisa di barisnya",
      wall: "Terlalu dekat dinding",
      walkway: "Itu jalan pelanggan dan pelayan",
      overlap: "Sudah ada barang di situ",
      room: "Hanya di ruang makan, VIP, teras atau taman",
      place: "Barang ini tidak cocok di ruangan itu",
    },
    saveSignature: "Simpan Tampilan",
    signatureNamePlaceholder: "Nama tampilan (mis. \"Kemang Hangat\")",
    save: "Simpan",
    noSignatures: "Belum ada tampilan tersimpan. Buat satu di atas!",
    copyCode: "Salin kode",
    apply: "Terapkan",
    importSignature: "Impor Tampilan",
    signatureCodePlaceholder: "Tempel kode di sini",
    import: "Impor",
    floor: {
      checker: "Kotak klasik",
      kitchen_tile: "Keramik dapur",
      carpet_red: "Karpet merah",
      deck: "Papan teras",
      teraso: "Teraso",
      kayu: "Parket kayu",
      tegel: "Tegel kunci",
      bambu: "Anyaman bambu",
      batik: "Motif batik",
      marmer: "Marmer",
      rumput: "Rumput",
      bata: "Bata merah",
      batu: "Batu alam",
    },
    wall: { krem: "Krem", mint: "Mint", langit: "Biru langit", terakota: "Terakota", sage: "Hijau sage", mawar: "Merah muda", arang: "Arang" },
    furniture: { warung: "Warung", velvet: "Beludru", payung: "Payung", rotan: "Rotan", bistro: "Bistro", jati: "Kayu jati", neon: "Neon kafe" },
    finish: { steel: "Stainless", tembaga: "Tembaga", hitam: "Hitam doff", retro: "Retro mint" },
    decor: {
      pot_bunga: "Pot bunga",
      plant: "Tanaman",
      bush: "Semak",
      kipas: "Kipas angin",
      bangku: "Bangku taman",
      lamp: "Lampu berdiri",
      lampion: "Lampion",
      bookshelf: "Rak buku",
      sofa: "Sofa",
      tree_round: "Pohon",
      gerobak: "Gerobak pajangan",
      akuarium: "Akuarium",
      gunungan: "Gunungan wayang",
    },
  },
};

const en: Strings = {
  ui: {
    build: "Build",
    staff: "Staff",
    menu: "Menu",
    moreMenu: "More",
    map: "Map",
    goals: "Goals",
    perMin: "/min",
    served: "served",
    statsLabel: "Warung finances",
    dockLabel: "Main menu",
    open: "● OPEN",
    nextGoal: "Goal",
    claim: "Claim",
    claimReward: "Claim {amount}",
    closePanel: "Close panel",
    lvl: "Lv {n}/{max}",
    saran: "Suggested",
    moreInfo: "Details",
    locked: "🔒",
    owned: "✓ Owned",
    forSale: "For sale",
    max: "MAX",
    buildBtn: "Build",
    upgradeBtn: "Upgrade",
    needs: "Needs {what}",
    hire: "Hire",
    fullTeam: "Full team",
    dismiss: "Let one go",
    dismissed: "One {name} let go. No more wages for them.",
    wagePerDay: "{money}/day wage",
    addStoveFirst: "Add a stove first",
    unlock: "Unlock",
    improve: "Improve",
    mastered: "Mastered",
    buyLand: "Buy land",
    buyLotFirst: "Buy lot {n} first",
    lotN: "lot {n}",
    yourFirstBuilding: "your first building",
    done: "Done",
    ready: "Ready!",
    reward: "Reward {amount}",
    menuNote: "Recipes are shared by every branch. Each level raises the price by 8%; stars raise quality and what guests will spend. Cheap, Normal or Premium pricing is set per branch: ingredients cost the same, guests judge the price.",
    budgetLine: "Average bill {bill} · guests' budget {budget}",
    budgetOver: "Prices are above the guests' budget: {pct}% of guests stay away. Raise the rating or the ambience, or hold prices for now.",
    budgetOk: "✅ Prices fit: bill {bill}, guests' budget {budget}",
    budgetHigh: "⚠️ Too pricey: ~{pct}% of guests stay away",
    budgetHighHint: "Bill {bill} > guests' budget {budget}. Raise rating or ambience first.",
    sellsFor: "Sells for {price} · cooks in {sec}s",
    sellsForHere: "Sells for {price} here · next {next}",
    stockLeft: "Stock ≈{n} servings",
    soldOutBadge: "Sold out",
    localSpecialty: "Local favourite: {dish} +{pct}%",
    localBadge: "Local +{pct}%",
    guestsPerMin: "Guests per minute",
    flowArrivals: "Guests arriving",
    flowSeating: "Seating",
    flowKitchen: "Kitchen",
    flowService: "Service",
    tipClosed: "Your restaurant is closed. {what}.",
    tipArrivals: "Not enough guests. Build parking, a billboard, or improve the interior.",
    tipSeating: "Tables are full. Add tables in the Dining Hall, VIP Hall or Terrace.",
    tipKitchen: "The kitchen is the bottleneck. Hire chefs, add stoves, or upgrade tools.",
    tipService: "Waiters can't keep up. Hire more waiters or build a staff room.",
    addDish: "Add a dish to the menu",
    welcomeBack: "Welcome back, boss!",
    awayFor: "Your staff kept things running for {time} while you were away.",
    collect: "Collect",
    collected: "Earnings collected!",
    goalDone: "Goal complete! Reward collected.",
    upgraded: "{name} upgraded!",
    hired: "New {name} hired!",
    dishImproved: "{name} got tastier!",
    landBought: "Land purchased! New rooms can be built.",
    branchOpened: "Welcome to {name}! Build your new branch.",
    nowViewing: "Now at {name}",
    language: "Language",
    sound: "Sound",
    legendMine: "Your branch",
    legendHere: "You are here",
    legendOrder: "Unlock order",
    repLevel: "Lv {n}",
    repPoints: "{pts} / {next} points",
    repPointsMax: "{pts} points",
    repUp: "Juragan level up! Lv {n} · {title}",
    repTitles: ["Food Cart", "Street Stall", "Village Warung", "Eatery", "Family Restaurant", "City Restaurant", "Legendary Kitchen", "Icon of the Archipelago"],
    repHint: "Your Juragan level grows from points: 1 point per Rp1,000 of net profit, plus missions. Levels unlock new things; they don't raise prices.",
    levelTitle: "Juragan level",
    levelSub: "Lv {n} · {title}",
    levelPoints: "{pts} / {next} points",
    levelLeft: "{n} points to Lv {lv}",
    levelMax: "Top level: every title collected",
    earnTitle: "How to earn points",
    earnProfit: "Net profit: 1 point per Rp1,000, counted when the warung closes",
    earnToday: "Today's profit ≈ +{n} points at closing",
    earnTodayNone: "No profit yet today; a loss never takes points away",
    earnMissions: "Daily missions: {a} / {b} / {c} points (Easy / Medium / Hard)",
    earnGift: "Day-7 daily gift: +{n} points",
    earnOffline: "Net profit while you're away counts too",
    perksTitle: "Level rewards",
    perkTitle: "New title: {title}",
    perkEra: "Mission and daily rewards rise to Era {n}",
    perkReached: "Reached",
    perkAway: "{n} points to go",
    perksAll: "All levels",
    levelNote: "Levels never raise prices or pay cash: they bring titles and bigger rewards.",
    editProfile: "Edit profile",
    dailyTitle: "Daily Gift",
    dailyShort: "Gifts",
    shopTitle: "Warung Shop",
    leaderboardTitle: "Leaderboard",
    statisticsTitle: "Statistics",
    profileTitle: "Welcome, future Juragan!",
    settingsTitle: "Settings",
    accountSection: "Account",
    guestStatus: "Playing as a guest. Your progress is saved on this device. Sign in with Google to save it online and play on other devices.",
    signedInStatus: "Signed in as {email}. Your progress is saved online.",
    cloudOff: "Online sign-in isn't set up in this build. Progress is still saved on this device.",
    loginGoogle: "Sign in with Google",
    loginOpening: "Opening Google…",
    loginFailed: "Couldn't sign in with Google, please try again",
    saveNow: "Save online now",
    savedOnline: "Saved online",
    saveFailed: "Couldn't save online; progress is still safe on this device",
    signOut: "Sign out",
    profileSection: "Profile",
    edit: "Edit",
    soundOn: "Sound on",
    soundOff: "Sound off",
    musicOn: "Music on",
    musicOff: "Music off",
    textSize: "Text size",
    textNormal: "Normal",
    textLarge: "Large",
    textXL: "Extra large",
    volumeMaster: "Master volume",
    volumeMusic: "Music",
    volumeSfx: "Sound effects",
    volumeAmbient: "Ambience & traffic",
    profileEditTitle: "Juragan profile",
    profileHint: "Name your warung and choose who runs it. You can change this any time.",
    profileName: "Your warung's name",
    profilePlaceholder: "e.g. Warung Bu Sari",
    profileGender: "The owner is…",
    genderPria: "Male",
    genderWanita: "Female",
    honorific: { pria: "Pak", wanita: "Bu" },
    profileStart: "Open my warung!",
    profileTab1: "1. Profile",
    profileTab2: "2. Starting Point",
    profileNext: "Next →",
    profileBack: "← Back",
    start: {
      title: "Start as…",
      noDebt: "No family loan (less capital, a slower start)",
      withLoan: "Cash {cash} · loan {loan}, {installment}/week",
      noLoan: "Cash {cash} · no debt",
      modes: {
        rumahan: { name: "Selling from home", blurb: "Your own home kitchen, no rent. 2 seats, you cook." },
        warung: { name: "Tiny warung", blurb: "A rented stall on a Kemang side street. 4 seats, you cook." },
        rumahMakan: { name: "Small rented restaurant", blurb: "More seats, tools and staff. Bigger fixed costs." },
        warisan: { name: "Inherited shop", blurb: "A shop that's already open, with a mixed name (about 3★)." },
      },
      difficulty: { accessible: "Easy", recommended: "Recommended", hard: "Hard", story: "Challenge" },
    },
    profileSave: "Save",
    profileSaved: "Profile saved",
    welcomeOwner: "Welcome, {hon} Juragan! {name} is ready to open.",
    shopShort: "Shop",
    shopHint: "Everything can be reached for free. The shop only speeds things up — buy if you'd like to support the game.",
    shopTest: "TEST MODE — no real money is used.",
    shopUnavailable: "Purchases aren't available yet. Free play works exactly the same!",
    shopOwned: "Owned ✓",
    shopThanks: "Thank you! {name} is active",
    shopFailed: "Purchase failed, please try again later",
    shopGives: "Get {money} now",
    shopItems: {
      starter: { name: "Starter Pack", desc: "Start-up money worth 1 hour of income (min. Rp 100k). One-time." },
      night_shift: { name: "Night Shift", desc: "Earnings while you're away are doubled, forever." },
      tip_magnet: { name: "Tip Magnet", desc: "Guests leave tips twice as often, forever." },
      money_bag: { name: "Rupiah Bag", desc: "Instantly get 2 hours of income (min. Rp 250k)." },
      decor_neon: { name: "Neon Pack", desc: "Neon furniture and bright colors. Visual only, no gameplay impact." },
      decor_retro: { name: "Retro Pack", desc: "Retro décor and warm colors. Visual only, no gameplay impact." },
      decor_minimalist: { name: "Minimalist Pack", desc: "Neutral colors and clean design. Visual only, no gameplay impact." },
      outfit_batik: { name: "Batik Outfit", desc: "Batik floor and batik uniforms. Visual only, no gameplay impact." },
      sign_animated: { name: "Animated Sign", desc: "Glowing restaurant sign. Visual only, no gameplay impact." },
    },
    testPayTitle: "Simulated payment",
    testPayBody: "This is test mode: no money is charged. Continue buying {name} for {price}?",
    testPayOk: "Simulate payment",
    cancel: "Cancel",
    dailyHint: "The amounts stay fixed all week and grow until day 7. The week follows the calendar: a day you miss is skipped.",
    dailyMissed: "Missed",
    dailyPoints: "+{n} points",
    dailyDay: "Day {n}",
    dailyClaim: "Claim gift",
    dailyDone: "Claimed today",
    dailyBack: "Come back tomorrow for day {n}",
    dailyGot: "Daily gift +{money}",
    starUp: "⭐ {name} earned star {n}! Price ×1.35",
    nextStar: "Next ★ at Lv {n}",
    allStars: "All stars collected!",
    mapTitle: "City Map",
    mapHint: "Pick a location to open a branch or visit one.",
    here: "● Here",
    visit: "Visit",
    openBranch: "Open branch",
    prices: "prices ×{mult}",
    cityLockedNote: "Run {n} branches in {city} to unlock this city.",
    comingSoon: "Coming soon",
    cityComingSoonNote: "{city} is coming soon! Grow your warung in Jakarta for now.",
    designSoonTitle: "The Design menu is coming soon",
    soonShort: "Soon",
    designSoonNote: "Decor, floors, walls and furniture to make your warung your own are on the way. Stay tuned!",
    branchesHere: "{n}/{total} branches",
    buildRoom: "Build {name}",
    saleSign: "FOR SALE",
    lockedSign: "LOCKED",
    billboardTagline: "CHAMPION TASTE, FRIENDLY PRICES",
    mapButton: "Map",
    visitTitle: "Visiting {name}, {city}",
    visitOpen: "You don't have a branch here yet. Open one to start building.",
    visitLocked: "{city} is still locked. Run {n} branches in {prev} first.",
    backHome: "Back to my branch",
    lookAround: "Look around",
    needBranchHere: "Open a branch in {name} first to build here.",
    vacantSign: "BRANCH SITE",
    tapToOpen: "tap to open a branch",
    eventBurnoutTitle: "Staff burnout",
    eventBurnoutEffect: "Cooking {pct}% slower",
    eventBurnoutFix: "Rotate breaks, treat the team, or hire another chef.",
    eventBurnoutFixFull: "The kitchen is full: rotate breaks or treat the team.",
    eventBurnoutTight: "The kitchen is the bottleneck right now.",
    eventBurnoutLoose: "The kitchen has room to spare: little effect for now.",
    eventBreakTitle: "Chefs taking turns to rest",
    eventBreakFix: "Fatigue is already down; the kitchen is back to normal after the break.",
    fatigueTitle: "Chefs getting tired · {pct}%",
    fatigueFix: "The kitchen has been flat out. Give them a break before they burn out.",
    fatigueWarn: "Chefs at {branch} are getting tired ({pct}%)",
    fatigueLabel: "Kitchen fatigue",
    actionBreak: "Break 30s",
    actionTreat: "Treat the team · {cost}",
    eventLeft: "{time} left",
    eventStarted: "{title} at {branch}!",
    localSaveFailed: "Couldn't save on this device. Retrying automatically.",
    missionsTitle: "Daily Missions",
    dailyCount: "Done today: {n} / {total}",
    dailyBonusHint: "Finish them all: {amount} bonus",
    dailyAllDone: "All of today's missions are done! {amount} bonus collected.",
    dailyTomorrow: "New missions tomorrow",
    reroll: "Swap",
    rerollLabel: "Swap this mission (once a day)",
    missionProgress: "{n} / {target}",
    missionClaimed: "Daily mission done! +{amount}",
    missionBonus: "All of today's missions done! +{amount} bonus",
    pathTitle: "Juragan's Path",
    pathStep: "Step {n} / {total}",
    pathDone: "Every step of Juragan's Path is done!",
    walkoutPop: "😠 Too slow!",
    cloudLoaded: "A newer online save was loaded.",
    missionAt: "{title} at {branch}",
    ratingChip: "★ {r}",
    turnedAwayPop: "🚪 Full!",
    soldOutPop: "🚫 {dish} sold out",
    challengeGoal: "Serve {n} guests before the rush ends, with at most {w} walk-outs",
    challengeHint: {
      kitchen: "The kitchen will overflow: add chefs or tools",
      seating: "Seats will run out: guests will queue at the door",
      service: "Waiters will fall behind: hire more",
      arrivals: "Your warung can take this crowd",
    },
    challengePick: "Pick within {s}s, or play it relaxed (Easy, 50% reward)",
    challengeTierLine: "{n} guests · max {w} walk-outs",
    challengeNeed: "{n} guests · ≤{w} out",
    challengeAuto: "{s}s → relaxed",
    challengeRiskShort: { mudah: "No risk", sedang: "Fail: ★1", sulit: "Stake {stake}" },
    challengeRisk: { mudah: "No risk", sedang: "Fail: one ★1 review", sulit: "Stake {stake}; fail: lost + two ★1 reviews" },
    challengeProgress: "Served {n}/{target} · Walk-outs {w}/{max}",
    challengeObserve: "Relaxed",
    challengeWon: "Challenge cleared! +{amount}",
    challengeWonStake: "Challenge cleared! +{amount}, stake returned",
    challengeLost: "Challenge failed, no loss.",
    challengeLostCost: "Challenge failed: stake {stake} lost, {n} ★1 reviews",
    challengeLostReviews: "Challenge failed: {n} ★1 reviews",
    challengeCleared: "Cleared!",
    nightElectricity: "Night electricity",
    ratingAbout: "Rated {r} from the last {n} reviews. Guests who wait too long leave without paying and give ★1; a high rating brings more guests.",
  },
  facility: {
    kitchen: { name: "Kitchen", blurb: "Each level adds a stove. One chef cooks per stove." },
    dining: { name: "Dining Hall", blurb: "Each level adds a table for two." },
    tools: { name: "Kitchen Tools", blurb: "Better woks, ovens and fridges. +15% cooking speed per level." },
    interior: { name: "Interior Design", blurb: "Plants, wayang art and lighting. More guests, +4% patience, and brighter night lighting." },
    restroom: { name: "Restrooms", blurb: "Happier guests: +2 satisfaction per level." },
    storage: { name: "Cold Storage", blurb: "Ingredients keep longer: −20% spoilage per level." },
    vip: { name: "VIP Hall", blurb: "Each level adds a VIP table. VIP guests pay 50% more." },
    parking: { name: "Parking Lot", blurb: "More drivers stop by. +25% customers per level." },
    terrace: { name: "Garden Terrace", blurb: "Each level adds an outdoor table." },
    staffroom: { name: "Staff Room", blurb: "Rested staff work faster. +15% staff speed per level." },
    office: { name: "Manager Office", blurb: "+3h offline earnings cap and +15% offline rate per level." },
    billboard: { name: "Billboard", blurb: "City-wide advertising. +20% customers per level." },
    awning: { name: "Awning", blurb: "Shelters the terrace from light rain." },
    drainage: { name: "Drainage", blurb: "Prevents flooding during heavy rain." },
    backup_power: { name: "Generator", blurb: "Keeps the warung open during power outages." },
    cold_storage: { name: "Extra Cold Storage", blurb: "Ingredients don't spoil quickly in hot weather." },
  },
  lot: { 1: "Starter Plot", 2: "East Lot", 3: "Front Yard", 4: "Annex Lot" },
  staff: {
    chef: { name: "Chef", desc: "Cooks orders. One chef per stove." },
    waiter: { name: "Waiter", desc: "Carries food from the kitchen to tables." },
    cleaner: { name: "Cleaner", desc: "Keeps the warung and restrooms clean." },
    manager: { name: "Manager", desc: "Manages operations and staff." },
    storekeeper: { name: "Storekeeper", desc: "Manages ingredient inventory." },
    supervisor: { name: "Supervisor", desc: "Ensures smooth service." },
    marketing: { name: "Marketing", desc: "Attracts more guests through promotions." },
  },
  mission: {
    serve: "Serve {n} guests",
    rush: "Serve {n} guests during a rush",
    vip: "Serve {n} VIP guests",
    earn: "Earn {n} from sales",
    sell: "Sell {n} {dish}",
    tips: "Pick up {n} tips",
    tipMoney: "Collect {n} in tips",
    upgrade: "Buy {n} rooms, land or staff",
    cook: "Level up recipes {n} times",
  },
  tier: { mudah: "Easy", sedang: "Medium", sulit: "Hard" },
  goal: {
    hire_waiter: "Hire your first helper and open the warung",
    serve_25: "Serve 25 guests",
    decor_1: "Make it yours: build interior Lv 1",
    dish_star: "Get one dish to ★1 (level 5)",
    tables_4: "Grow the dining hall to 4 tables",
    tools_3: "Upgrade kitchen tools to level 3",
    lot_2: "Buy the East Lot",
    vip_1: "Open the VIP Hall",
    serve_500: "Serve 500 guests",
    lot_3: "Buy the Front Yard",
    branch_2: "Open a second branch from the Map",
    parking_1: "Build a parking lot",
    lot_4: "Buy the Annex Lot",
    office_1: "Build a manager office",
    city_bandung: "Open a branch in Bandung",
    branches_6: "Run 6 branches",
    city_yogyakarta: "Open a branch in Yogyakarta",
    city_surabaya: "Open a branch in Surabaya",
    city_bali: "Open a branch in Bali",
    branch_all: "Open a branch in every location",
  },
  reason: {
    noBranch: "Branch not open",
    needLot: "Buy the {lot} first",
    maxLevel: "Already at max level",
    noMoney: "Not enough money",
    allLand: "All land already owned",
    needStove: "Add a stove first (upgrade the kitchen)",
    staffFull: "Staff is full",
    mastered: "Recipe mastered",
    alreadyOpen: "Branch already open",
    cityLocked: "Open 2 branches in {city} first",
    comingSoon: "This city is coming soon",
    unknownGoal: "Unknown goal",
    claimed: "Already claimed",
    notDone: "Not finished yet",
    dailyTaken: "Today's gift is already claimed",
    nameShort: "The name needs at least 2 characters",
    nameLong: "The name can be at most 24 characters",
    noGender: "Choose who runs the warung",
    repLow: "Needs a higher reputation",
    styleLocked: "Buy this style first",
    badSpot: "It can't go there",
    noItem: "That item doesn't exist",
    rerollUsed: "Today's swap is already used",
    notTired: "The chefs aren't tired yet",
    onBreak: "The chefs are already on a break",
    treated: "The team has already been treated",
    lastStaff: "The warung needs at least one person in this role",
    noLoan: "There is no loan",
    recovery: "Recovery mode: spending is locked until cash recovers",
    notInRecovery: "A rescue loan is only offered in recovery mode",
    campaignRunning: "A campaign is already running here",
    menuFull: "The menu slots are full: take a dish off, or raise the kitchen level",
    menuLast: "The menu needs at least one dish",
    rescueUsed: "The rescue loan has already been used in this recovery",
    keepOne: "The warung needs at least one, or a cook would lose their stove",
    loanActive: "An online loan is already active",
    bankIneligible: "Not yet eligible for Kredit Usaha",
  },
  missing: {
    kitchen: "Build a kitchen",
    dining: "Build a dining hall",
    chef: "Hire a chef",
    waiter: "Hire a waiter",
  },
  city: {
    jakarta: "The capital that never sleeps",
    bandung: "The cool city of flowers",
    yogyakarta: "City of culture and students",
    surabaya: "City of heroes on the strait",
    bali: "Island of the gods",
  },
  loc: {
    kemang: "Leafy streets with cafés and a little canal",
    monas: "Merdeka Square park and the national monument",
    kotatua: "Colonial square, ontel bikes and old halls",
    ancol: "Beach, a Ferris wheel and the sea breeze",
    dago: "Hillside cafés among the pine forest",
    braga: "Art deco street and painting galleries",
    lembang: "Tea gardens at the foot of a volcano",
    malioboro: "Legendary street of becak and horse carts",
    kraton: "The Sultan's palace and its joglo pavilions",
    prambanan: "A grand temple amid the rice fields",
    tunjungan: "Downtown towers and the Heroes Monument",
    perak: "A busy port of ships and containers",
    kenjeran: "East beach and the long bridge to Madura",
    seminyak: "Sunset beach and seaside clubs",
    ubud: "Terraced rice fields and temples in the jungle",
    uluwatu: "Tall cliffs and a temple above the sea",
  },
  calendar: {
    weekday: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    weekdayShort: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    month: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    phase: { pagi: "Morning", siang: "Midday", sore: "Afternoon", malam: "Night", larut: "Late night", tutup: "Closed" },
    season: { hujan: "Rainy season", kemarau: "Dry season" },
    chip: "{wd} · {time} · {phase}",
    chipLabel: "Clock and calendar: {wd} {time}, {phase}. Open the calendar",
    title: "Calendar",
    date: "{weekday}, {month} {date} · Year {year}",
    dayN: "Day {n}",
    today: "Today",
    thisWeek: "This week",
    monthTitle: "{month} · Year {year}",
    timeline: "Today's schedule",
    now: "Now",
    noRush: "No special rush",
    everyDay: "Every day: {list}",
    about: "1 second = 2 minutes at the warung. The clock stops while the game is closed, so you never miss a weekend.",
    closedTitle: "Closed · {weekday}, day {n} done",
    summary: "{served} guests · {money} · {walkouts} walk-outs",
    reopen: "Opens again at 06:00",
    special: { newYear: "New Year", independence: "Independence Day" },
    weather: {
      cerah: "Clear and hot",
      berawan: "Cloudy",
      hujan_ringan: "Light rain",
      hujan_deras: "Heavy rain",
      badai: "Thunderstorm",
      gelombang_panas: "Heatwave",
      banjir: "Local flood",
    },
    effectGuests: "guests {pct}",
    effectDrinks: "iced drinks ×{x}",
    effectNone: "no effect",
    weatherToday: "Weather today: {weather} · {effect}",
    besok: "Tomorrow: {weather} · {effect}",
    counterTip: "Suggested prep for tomorrow: {list}",
    counters: { awning: "Awning", indoor_seating: "Indoor seating", backup_power: "Generator", cold_storage: "Extra Cold Storage", drainage: "Drainage" },
    forecastNote: "Forecast, {pct}% right",
    secToday: "Today's results",
    secReview: "Shift review",
    secTomorrow: "Get ready for tomorrow",
    starsLabel: "Shift stars",
    starsWhy: { all: "A perfect shift!", walkouts: "More than 8% of guests walked out", satisfaction: "Guest satisfaction under 75" },
    starsPoints: "+{points} Juragan points",
    startNow: "Continue",
    rest: "Rest",
    resting: "The clock is stopped. Tap Continue when you're ready.",
    soldOut: "🚫 Sold out today: {list}",
    restock: "🧺 Tomorrow's ingredients ordered: {money}",
  },
  market: {
    row: "👥 Now: {list}",
    open: "Market",
    title: "Guests here",
    sub: "Who comes at each time, and what they pick",
    type: {
      ojek: "Ojek & commuters",
      office: "Office workers",
      student: "Students",
      family: "Families",
      tourist: "Tourists",
      vip: "VIP guests",
      foodie: "Food lovers",
      begadang: "Night owls",
      delivery: "Delivery",
    },
    likes: { rice: "rice", noodles: "noodles", drinks: "drinks", soups: "soups", snacks: "snacks", premium: "premium", specialty: "local dishes" },
    line: "{pct}% · likes {likes} · picks {dish} most here",
    hint: "Banners bring more students and ojek. A menu that fits each time's guests sells more.",
  },
  menuBoard: {
    slots: "🍽️ Menu here: {n}/{slots} slots",
    focus: " · empty slots: cooking +{pct}%",
    special: "⭐ Special: {dish} (+20% chosen)",
    noSpecial: "⭐ No special yet",
    onMenu: "On the menu ✓",
    addToMenu: "Put on the menu",
    full: "Menu slots full",
    makeSpecial: "⭐ Make it the special",
    isSpecial: "⭐ Special",
    role: { andalan: "Signature", pelengkap: "Side", untung: "Profit maker", cepat: "Fast seller", penarik: "Crowd puller", musiman: "Seasonal" },
    paketRow: "🍱 Combos ({n}/{slots}): {list}",
    paketNone: "🍱 No menu combos (−10% bill, +60% add-on drink)",
    paketOpen: "Combos",
    paketTitle: "Menu combos",
    paketSub: "Pair a main + drink (−10% total · classic pairs give +5 satisfaction)",
    paketFavorite: "★ Classic",
    paketRemove: "Remove",
    paketAdd: "Pair",
    paketEmpty: "Keep at least 1 main and 1 drink on this branch's menu to build a combo.",
    opsTitle: "Daily operations",
    tilePaket: "Combos",
    tileOrder: "Stock order",
    tileMarket: "Guest mix",
    tilePromo: "Marketing",
    paketShort: "{n}/{slots} active",
    tileNone: "None running",
    secActive: "On the menu",
    secBench: "Bench (off menu)",
    secLocked: "Locked recipes",
    tabDishes: "🍽️ Dishes",
    tabOps: "📋 Operations",
    group: { star: "Popular & profitable", workhorse: "Popular, thin margin", puzzle: "Profitable, quiet", dog: "Quiet & thin" },
    tip: { star: "keep its quality", workhorse: "raise its price or cut its cost", puzzle: "make it the special or promote it", dog: "take it off the menu" },
    line: "🍽️ {group}: {dishes}",
    open: "Menu report",
    title: "Menu report",
    sub: "Day {n} at this branch",
    row: "{n} servings · {money} profit",
    soldOutBusy: "{dish} sold out from strong demand",
    soldOutShort: "{dish} sold out from short stock",
    empty: "Nothing sold yet.",
  },
  campaign: {
    title: "Marketing",
    sub: "Bring in more guests",
    name: { spanduk: "Banner & flyers", promo_medsos: "Social media promo" },
    note: { spanduk: "+15% guests · 1 day", promo_medsos: "+25% guests · 2 days · may go viral" },
    forecast: "≈ +{low}–{high} guests",
    warn: "⚠ The warung will be full: ≈{n} guests a day it can't serve (queues, walk-outs)",
    repeat: "Repeated too soon: half the effect",
    launch: "Launch · {money}",
    running: "📣 {name} until day {day}",
    none: "📣 No campaign running",
    open: "Marketing",
    viral: "🔥 {name} went viral today!",
    report: "📣 {name} done: +{guests} guests, {money} after its cost",
    tomorrow: "📣 Tomorrow: {name}",
    stop: "Stop promotion",
    rules: "One campaign per branch. Campaigns pause while the game is closed.",
  },
  order: {
    title: "Ingredient order",
    sub: "Ordered each night, arrives next morning",
    howMuch: "How much",
    fromWho: "From whom",
    level: {
      hemat: { name: "Lean", note: "just the forecast, may sell out" },
      seimbang: { name: "Balanced", note: "+15% spare" },
      aman: { name: "Safe", note: "+35%, rarely sells out" },
    },
    supplier: {
      agen: { name: "Pak Joko's wholesale", note: "normal price · arrives 06:00 · always on time · min. Rp50k" },
      pasar: { name: "Market", note: "−15% · price moves ±8% · 1 in 10 is 2 hours late" },
    },
    cost: "≈ {money}",
    tonight: "Tonight's order: {money}. Changing it replaces the order.",
    note: "If you don't change it, the last choice is used again.",
    forecast: "Tomorrow's forecast: ≈{n} servings (from real sales and the weather)",
    row: "🧺 Tomorrow's stock: {level} · {supplier} · {money}",
    open: "Change",
    emergency: "Emergency buy · {money}",
  },
  crew: {
    choose: "Pick a hire",
    pickTitle: "Choose a {role}",
    pickSub: "Three candidates, new ones every day",
    stat: { speed: "Quick", skill: "Skilled", stamina: "Hardy" },
    trait: {
      cekatan: { name: "Nimble", note: "15% faster" },
      ramah: { name: "Friendly", note: "tips +30%" },
      teliti: { name: "Careful", note: "50% fewer mistakes" },
      kuat: { name: "Sturdy", note: "stamina +50%" },
      kalem: { name: "Calm", note: "patient in rushes" },
      pelupa: { name: "Forgetful", note: "more mistakes, wage -20%" },
      none: { name: "Plain", note: "no trait" },
    },
    wageDay: "{money}/day wage",
    empty: "Today's candidates are all taken. New ones arrive tomorrow.",
    joined: "{name} joined as {role}!",
    released: "{name} let go. No more wages for them.",
    lv: "Lv {n}",
    stamina: "Stamina",
    tired: "Tired",
    release: "Let go",
    keepOne: "Keep one",
    rosterNote: "Stamina runs down while working and recovers when it's quiet. Tired people work 30% slower.",
  },
  rush: {
    malam_minggu: { title: "Saturday night", blurb: "Young crowds hang out at the cafés until late!" },
    makan_siang: { title: "Office lunch rush", blurb: "Office workers flood in for a quick lunch." },
    rombongan_turis: { title: "Tour group", blurb: "A tour bus pulls up and a whole group hops off at once!" },
    libur_akhir_pekan: { title: "Weekend holiday", blurb: "Families pack the beach and everyone is hungry." },
    sarapan_kilat: { title: "Breakfast dash", blurb: "Commuters stop for a quick breakfast, all in a hurry!" },
    car_free_day: { title: "Car Free Day", blurb: "The road is closed; joggers and cyclists drop in for a drink!" },
    pulang_sekolah: { title: "After school", blurb: "Students swarm in for snacks after class." },
    keluarga_besar: { title: "Big family", blurb: "Whole families arrive for dinner together!" },
  },
  t2Phase2: {
    prepWindow: {
      title: "Prep",
      phaseLabel: "Phase: {phase}",
      timeLeft: "Left: {time}",
      skip: "Skip {time}",
      weather: "Weather",
      guestMix: "Guest Mix",
      guests: "Guests",
      suggested: "Suggested",
      focus: "Focus",
      special: "Special",
      lateOpen: "Late open",
      order: "Order",
      marketing: "Marketing",
      events: "Events",
      none: "None",
      nextDay: "Next Day",
      qty: "{n} qty",
      budget: "Budget: {money}",
      tier: "Tier {n}",
      total: "{count} orders",
      phase: { pagi: "Morning", siang: "Midday", sore: "Afternoon", malam: "Night", larut: "Late night", tutup: "Closed" },
    },
    shiftReport: {
      title: "Report",
      stars: "Stars",
      starsDesc: "3 stars: great service, 2 stars: good, 1 star: needs improvement",
      statement: "Daily Statement",
      menuReport: "Menu Report",
      popularity: "Popularity",
      popularityDesc: "Dish popularity and suggestions based on guest behavior",
      warnings: "Warnings",
      noWarnings: "No warnings",
    },
    marketPanel: {
      title: "Market",
      guestMix: "Guest Mix",
      phase: "Phase",
      share: "Share",
      rival: "Rival",
      advantage: {
        higher: "Higher",
        equal: "Equal",
        lower: "Lower",
      },
    },
    weather: {
      title: "Weather",
      cerah: "Clear / Hot",
      berawan: "Cloudy",
      hujanRingan: "Light Rain",
      hujanDeras: "Heavy Rain",
      badai: "Thunderstorm",
      gelombangPanas: "Heatwave",
      banjir: "Local Flood",
      forecast: "Forecast",
      accurate: "Accurate",
      inaccurate: "Inaccurate",
      effects: "Effects",
      arrivals: "Arrivals",
      coldDrinks: "Cold Drinks",
      takeaway: "Takeaway",
      terrace: "Terrace",
      powerCut: "Power Cut",
      spoilage: "Spoilage",
      counter: "Counter",
      awning: "Awning",
      indoor: "Indoor",
      backupPower: "Backup Power",
      coldStorage: "Cold Storage",
    },
    campaigns: {
      spanduk: "Banner",
      spandukDesc: "Visibility +15%, ojek & student guests +30%",
      promoMedsos: "Social Media Promo",
      promoMedsosDesc: "Traffic +25%, student guests +25%, 5% viral chance",
      promoPembukaan: "Opening Promo",
      promoPembukaanDesc: "Prices -15%, +35 first-visit conversion",
      startCampaign: "Start Campaign",
      forecast: "Forecast",
      cost: "Cost",
      extraGuests: "Extra Guests",
      capacityWarning: "Capacity Warning",
      viralPotential: "Viral Potential",
    },
    suppliers: {
      title: "Suppliers",
      pasar: "Traditional Market",
      pasarDesc: "15% cheaper, high volatility, 90% reliability",
      agen: "Wholesaler (Pak Joko)",
      agenDesc: "Base price, 100% reliable, next-day delivery",
      darurat: "Emergency",
      daruratDesc: "60% premium, same-phase delivery",
      order: "Order",
      qty: "Qty",
      price: "Price",
      cost: "Cost",
      expected: "Expected",
      delivery: "Delivery",
      sameDay: "Same day",
      nextDay: "Next day",
      reliability: "Reliability",
      minOrder: "Min Order",
      noMinOrder: "None",
      orderPlaced: "Order placed",
      pending: "Pending",
      delivered: "Delivered",
      late: "Late",
    },
    ingredients: {
      title: "Ingredients",
      stock: "Stock",
      batches: "Batches",
      expiry: "Expiry",
      quality: "Quality",
      unused: "Unused",
      expired: "Expired",
      lowStock: "Low stock",
      outOfStock: "Out of stock",
      reorder: "Reorder",
      recommended: "Recommended",
      cost: "Cost",
      projected: "Projected",
      stockoutPolicy: "Stockout Policy",
      stopSelling: "Stop selling",
      emergencyBuy: "Emergency buy",
      substitute: "Substitute",
      limit: "Limit portions",
    },
  },
  board: {
    tabs: { lifetime: "Richest", speed: "Fastest to Lv 10", weekly: "This week" },
    casual: "Casual board: scores come from players' devices and aren't server-verified.",
    about: {
      lifetime: "All-time earnings.",
      speed: "Quickest time to reach Lv 10.",
      weekly: "Earnings this week.",
    },
    loading: "Loading rankings…",
    empty: "No one on this board yet. Be the first!",
    offline: "Online rankings aren't on in this version.",
    guest: "Sign in with Google to keep your place on every device.",
    you: "You",
    yourRank: "Your rank",
    weeklySoon: "The weekly board is coming soon. Until then, chase the Richest board!",
  },
  stats: {
    hint: "Your warung's story so far.",
    served: "Guests served",
    earned: "Total earned",
    tips: "Tips collected",
    playTime: "Time played",
    bestSeller: "Best seller",
    mastered: "5-star dishes",
    busiest: "Busiest hour",
    fastest: "Fastest order",
    byHour: "Orders by hour",
    byHourEmpty: "No orders recorded yet.",
    chartLabel: "Orders by hour. Busiest at {hour}.",
    sales: "Dish sales",
    salesEmpty: "No dishes sold yet.",
    orders: "{n} orders",
    sold: "{n} sold",
    dishes: "{n} dishes",
    seconds: "{n}s",
  },
  books: {
    title: "Daily statement",
    hint: "Sales aren't profit: ingredients come off every order; wages, rent, utilities and cleaning are charged when the warung closes at 02:00.",
    today: "Today",
    dayN: "Day {n}",
    gross: "Sales",
    cogs: "Ingredients (COGS)",
    tips: "Tips",
    wages: "Wages",
    rent: "Rent",
    utilities: "Power, water & gas",
    cleaning: "Cleaning",
    fees: "QRIS fees",
    permits: "Permits & tax (estimate)",
    maintenance: "Equipment upkeep",
    net: "Net profit",
    none: "The first statement comes when the warung closes at 02:00.",
    byBranch: "Net profit by branch",
    closedProfit: "Books closed for day {n}: net profit {money}",
    closedLoss: "Books closed for day {n}: net loss {money}",
    offlineHint: "This is net profit: sales minus ingredients, wages, rent and power. Without you the warung runs slower, for a limited number of hours.",
    offlineLine: "{time} · {pct}% efficiency",
    offlineCosts: "Ingredients & costs",
    offlineNone: "Costs were higher than sales, so the warung made no profit while you were away. Cut idle staff or bring in more guests.",
    offlineBoost: "Night Shift ×{mult}",
    offlineSoldOut: "Sold out: {list}",
    offlineOk: "Got it",
    repay: "Repay",
    loanPaid: "Family loan installment {money} paid. {left} left.",
    loanDelayed: "Cash is short: the {money} installment moves a week.",
    loanRepaid: "The family loan is paid off!",
    reserveWarn: "Dips into working capital: cash left would cover under 2 days of costs",
    shiftStarsRep: "Stars: {points} points",
  },
  coach: {
    tips: {
      build: "This is what holds your warung back today. Tap it to jump to the ★ Suggested card: the purchase that adds the most guests.",
      staff: "The red bar is what limits your guests. If Service or Kitchen is red, hire on the cards below.",
      menu: "Set each dish's price: 🙂 Cheap draws more guests, 🤩 Premium earns more per plate. Follow the \"most profit\" badge.",
      goals: "Finish daily missions for cash and Juragan points. Five new missions every day.",
      finance: "Today's profit = sales minus Ingredients, Wages, Rent and other costs. Green is profit, red is a loss.",
      level: "Profit and missions raise your level. The next level rewards are in this list.",
      weather: "Bad weather reduces guests. Buy an Awning so the terrace works in light rain, or Indoor Seating for full protection.",
      campaign: "Marketing campaigns attract more guests of specific types. Check the guest forecast to pick the right campaign.",
      order: "Pick how much buffer to keep (Lean/Balanced/Safe) and which supplier to use (reliable Wholesaler vs cheaper Market).",
      report: "The menu report groups dishes from star sellers to slow earners so you can refine tomorrow's menu.",
    },
    ok: "OK",
    skipAll: "Skip all",
    guide: "Guide",
    guideHint: "Words you'll see often, and the tips for new players.",
    glossaryTitle: "Glossary",
    glossary: [
      { term: "Profit", def: "What's left: sales minus every cost." },
      { term: "Ingredients", def: "What the food costs, paid for each plate sold." },
      { term: "Wages", def: "What cooks and servers are paid each day." },
      { term: "Rent", def: "The daily cost of the place: land and seats." },
      { term: "Other", def: "Power, water, gas, upkeep and cleaning." },
      { term: "Guests/day", def: "How many guests your warung serves in a day." },
      { term: "Limit", def: "What holds your guests back most: seats, kitchen, servers, arrivals or price." },
      { term: "★ Suggested", def: "The purchase that adds the most guests today." },
      { term: "Juragan points", def: "From profit and missions; they raise your Juragan level." },
    ],
    replay: "Show the tips again",
    replayDone: "The tips will appear again in each panel",
  },
  explain: {
    limitPrice: "Prices are above the guests' budget ({bill} vs {budget}): {pct}% of guests stay away. Suggestion: raise the rating or ambience, or hold off on recipe upgrades.",
    limitArrivals: "Arrivals are the limit: {n} guests/min. Suggestion: raise the rating, interior, parking or billboard.",
    limitSeating: "Seats are full: {seats} seats serve {n} guests/min. Suggestion: add tables.",
    limitKitchen: "The kitchen is slowing things down: {chefs} cooks, {sec} s per dish on average. Suggestion: add a cook, a stove or tools.",
    limitService: "Servers can't keep up: {waiters} servers for {n} guests/min. Suggestion: hire a server.",
    limitMissing: "The warung isn't open yet: it still needs {what}.",
    limitShort: { price: "💸 Too pricey", arrivals: "🚶 Few guests", seating: "🪑 Seats full", kitchen: "🍳 Kitchen busy", service: "🛎️ Servers swamped", missing: "🔒 Not open yet", paused: "⏸️ Closed for now" },
    limitPaused: "This branch is closed for now: reopen it from the cash alert.",
    preview: "After: guests/day {g0} → {g1} · profit/day {delta}",
    previewNeck: "bottleneck {from} → {to}",
    effectGuests: "+{n} guests/day",
    effectProfit: "+{money}/day",
    effectNone: "no extra guests",
    necks: { arrivals: "arrivals", seating: "seats", kitchen: "kitchen", service: "service", closed: "closed" },
    tiers: { murah: "Cheap", normal: "Normal", mahal: "Premium" },
    tierProfit: "Profit/day at this branch: Cheap {murah} · Normal {normal} · Premium {mahal}",
    tierBest: "most profit",
    tierGroup: "{dish} price",
    forecastHint: "Ingredients, overtime and cleaning follow guests and come off sales.",
    estimate: "Estimate (full day)",
    gap: {
      partDay: "The warung was open for only part of the day.",
      walkouts: "{n} guests walked out without paying.",
      busier: "Better than estimated: a busier day than average, or the warung changed during the day (the estimate uses the setup at closing).",
      quieter: "Worse than estimated: a quieter day than average, or the warung changed during the day (the estimate uses the setup at closing).",
    },
  },
  finance: {
    title: "Cash running low",
    recoveryTitle: "Recovery mode",
    status: "Cash {cash} · fixed costs {fixed}/day · covers {days} days",
    locked: "Spending is locked until cash covers a day of costs. Your progress and warung are safe; nothing is deleted.",
    lowNote: "Cash is low. Cut costs now, before it goes below zero.",
    biggest: "Biggest costs per day",
    plan: "Suggested moves",
    none: "No suggestions yet: let the warung sell for a while.",
    pauseAct: "Close {branch} for now · saves {money}/day",
    dismissAct: "Let 1 {role} go at {branch} · saves {money}/day",
    sellAct: "Sell {facility} at {branch} · +{money}",
    supplierAct: "Switch to Market at {branch} · saves ~{money}/day",
    shrinkMenuAct: "Drop {dish} from {branch} menu · +{money}/day",
    stopCampaignAct: "Stop {name} at {branch}",
    bankLoanAct: "Apply for bank credit (limit {limit}) · arrives 06:00",
    rescueAct: "Rescue loan {money} · {total} to repay over 4 weeks",
    branches: "Branches",
    pause: "Close for now",
    reopen: "Open again",
    closedNow: "closed for now",
    lastOpenWarn: "{name} is your only open branch. Closing it stops all income, while rent and upkeep still have to be paid.",
    lastOpenConfirm: "Yes, close it",
    alertRecovery: "Recovery mode",
    alertLow: "Cash running low",
    alertPaused: "A branch is closed",
    started: "Cash went below zero: recovery mode has begun. Open its suggested moves.",
    ended: "Cash has recovered! Spending is unlocked.",
    sell: "Sell · +{money}",
    sold: "{name} sold: +{money}",
    pausedTip: "This branch is closed for now: no guests and no wages; rent and upkeep continue.",
    money: {
      title: "Money",
      open: "Open money",
      chipToday: "today",
      today: "Today's profit",
      profit: "Profit",
      yesterday: "Yesterday",
      firstDay: "First day",
      where: "Where today's sales went",
      noSales: "No sales yet today.",
      parts: { cogs: "Ingredients", waste: "Spoiled stock", marketing: "Marketing", wages: "Wages", rent: "Rent", other: "Other", profit: "Profit", net: "Profit" },
      assets: "Assets",
      cash: "Cash",
      debt: "Debt",
      noDebt: "Paid off",
      safe: "Safe to spend: {money}",
      week: "This week",
      weekLine: "Fixed costs {fixed} over 7 days",
      loanLine: "Installment {money} on Minggu · {left} still owed",
      applyLoan: "Apply for Loan",
      loanTitle: "Emergency Loan",
      loanSub: "Quick loan for working capital",
      loanAmount: "received now",
      loanTerms: "Repaid",
      loanWeekly: "per week",
      loanTotal: "Total repayment",
      loanNote: "Installments paid automatically every Sunday night. One emergency loan per episode.",
      loanConfirm: "Take Loan",
      loanReceived: "Loan received",
      noLoanAvailable: "No loan available at this time",
      details: "Details",
      warnTitle: "Needs attention",
      loansMenu: "Loans",
      loansHead: "Loans",
      loansSub: "Active debt: {money}",
      loansSubFree: "Debt-free",
      bankTabSubOk: "{pct}% flat · tomorrow 06:00",
      bankTabSubLocked: "🔒 {n}/5 checks",
      onlineTabSub: "Instant · 1%/day",
      onlineTabBusy: "1 active loan",
      bankProgress: "Bank eligibility ({n}/5 met)",
      sumReceive: "You get",
      sumPay: "Payment",
      sumTotal: "Total repay",
      whenNow: "Now",
      whenTomorrow: "Tomorrow 06:00",
      perWeekShort: "/ wk",
      perDayShort: "/ day",
      submitLoanAmt: "Apply · Receive {money}",
      yourLoans: "Your loans",
      noActiveLoans: "No active loans.",
      applySection: "Apply for a loan",
      lenderName: { family: "Family Loan", bank: "Business Credit (Bank)", online: "Online Loan", rescue: "Emergency Rescue" },
      lenderTag: { bank: "Cheap, arrives tomorrow 06:00", online: "Instant cash, expensive" },
      lenderBtn: "Choose",
      bankPending: "Disburses tomorrow 06:00",
      cancelPending: "Cancel",
      scheduleWeekly: "every Minggu 02:00",
      scheduleDaily: "daily 02:00",
      nextPay: "Installment {money} ({when}) · {left} left",
      overdueLine: "Overdue {money} (fees {fee})",
      bankChecks: {
        minDays: "Open ≥ 14 game days ({n}/14)",
        profit: "Positive 7-day average net ({money})",
        noLate: "No late bank payment in 14 days",
        notRecovery: "Not in Recovery Mode",
        noOther: "No active bank loan",
        limitLine: "Credit limit: {money}",
      },
      onlineWarnRecovery: "Recovery warning: daily payments make recovery harder.",
      onlineBusy: "Pay off the active online loan first.",
      formAmount: "Amount",
      formTenor: "Term",
      weeksUnit: "{n} weeks",
      daysUnit: "{n} days",
      summaryReceiveNow: "You receive now",
      summaryReceiveTomorrow: "Arrives tomorrow 06:00",
      summaryTotal: "Total to repay",
      summaryEachWeek: "{money} / week",
      summaryEachDay: "{money} / day",
      summaryRateBank: "Flat {pct}% per 4 weeks",
      summaryRateOnline: "3% upfront fee + 1%/day interest",
      summaryWorstBank: "If short: paid anyway (cash may go negative) & locks bank loans for 14 days (+1% next rate).",
      summaryWorstOnline: "If short: 0.5%/day late fee on overdue (total interest + fees capped at {cap}).",
      submitLoan: "Apply",
      loanAppliedOnline: "Online loan credited to cash!",
      loanAppliedBank: "Bank credit approved! Arrives tomorrow at 06:00.",
      loanCancelled: "Pending bank loan cancelled.",
    },
  },
  design: {
    title: "Design",
    hint: "Make your warung like no other: floors, walls, furniture, layout and decor.",
    enter: "Start renovating",
    done: "Done",
    renovating: "Renovating — the warung is briefly closed",
    room: { kitchen: "Kitchen", dining: "Dining Hall", vip: "VIP Hall", terrace: "Terrace", garden: "Garden" },
    tab: { floor: "Floor", wall: "Walls", furniture: "Furniture", finish: "Stoves", layout: "Layout", decor: "Decor", signature: "Signature" },
    buy: "Buy",
    use: "Use",
    inUse: "In use",
    needRep: "Reputation Lv {n}",
    ambience: "Ambience",
    ambienceBonus: "+{pct}% menu prices",
    charm: "{n} charm points",
    reset: "Reset",
    tapTable: "Tap a table, then tap its new spot on its row.",
    tapStove: "Tap a stove, then tap its new spot along the kitchen wall.",
    tapPlace: "Tap the floor to place the {name}.",
    tapDecor: "Tap a placed item to move or take it back (50% refunded).",
    picked: "{name} selected",
    takeBack: "Take back",
    tableName: "Table",
    stoveName: "Stove",
    placed: "{name} placed",
    removed: "{name} taken back · +{money}",
    moved: "Moved",
    noTables: "Build this room first.",
    onlyOutdoor: "For the terrace and garden",
    onlyIndoor: "For indoors",
    spot: {
      row: "Tables stay on their row",
      wall: "Too close to the wall",
      walkway: "That's where guests and waiters walk",
      overlap: "Something is already there",
      room: "Only in the dining hall, VIP hall, terrace or garden",
      place: "This item doesn't suit that room",
    },
    saveSignature: "Save Look",
    signatureNamePlaceholder: "Look name (e.g. \"Kemang Warm\")",
    save: "Save",
    noSignatures: "No saved looks yet. Create one above!",
    copyCode: "Copy code",
    apply: "Apply",
    importSignature: "Import Look",
    signatureCodePlaceholder: "Paste code here",
    import: "Import",
    floor: {
      checker: "Classic check",
      kitchen_tile: "Kitchen tile",
      carpet_red: "Red carpet",
      deck: "Deck boards",
      teraso: "Terrazzo",
      kayu: "Wood parquet",
      tegel: "Patterned tegel",
      bambu: "Woven bamboo",
      batik: "Batik motif",
      marmer: "Marble",
      rumput: "Grass",
      bata: "Red brick",
      batu: "Natural stone",
    },
    wall: { krem: "Cream", mint: "Mint", langit: "Sky blue", terakota: "Terracotta", sage: "Sage", mawar: "Rose", arang: "Charcoal" },
    furniture: { warung: "Warung", velvet: "Velvet", payung: "Parasol", rotan: "Rattan", bistro: "Bistro", jati: "Teak", neon: "Neon café" },
    finish: { steel: "Stainless", tembaga: "Copper", hitam: "Matte black", retro: "Retro mint" },
    decor: {
      pot_bunga: "Flower pot",
      plant: "Plant",
      bush: "Bush",
      kipas: "Standing fan",
      bangku: "Garden bench",
      lamp: "Floor lamp",
      lampion: "Lantern",
      bookshelf: "Bookshelf",
      sofa: "Sofa",
      tree_round: "Tree",
      gerobak: "Display cart",
      akuarium: "Aquarium",
      gunungan: "Gunungan wayang",
    },
  },
};

const DICTS: Readonly<Record<Lang, Strings>> = { id, en };
const LANG_KEY = "warung-mimpi:lang";

function readLang(): Lang {
  try {
    const v = typeof localStorage !== "undefined" ? localStorage.getItem(LANG_KEY) : null;
    return v === "en" ? "en" : "id";
  } catch {
    return "id";
  }
}

let current: Lang = readLang();
const listeners = new Set<(l: Lang) => void>();

export function lang(): Lang {
  return current;
}

/** Strings for the active language. */
export function S(): Strings {
  return DICTS[current];
}

export function stringsFor(l: Lang): Strings {
  return DICTS[l];
}

export function setLang(l: Lang): void {
  if (l === current) return;
  current = l;
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch (err) {
    console.warn("[i18n] could not persist language", err);
  }
  if (typeof document !== "undefined") document.documentElement.lang = l;
  listeners.forEach((fn) => fn(l));
}

export function onLangChange(fn: (l: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Replace {name} placeholders. */
export function fmt(template: string, vars: Readonly<Record<string, string | number>> = {}): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
