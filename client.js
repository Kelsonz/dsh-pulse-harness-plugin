/**
 * Client half of the DeepSeek Pulse bundle.
 *
 * Registers one entry in the frame-wide `shell.overlay` slot: a draggable,
 * double-click-collapsible Pulse card with the wallet balance, today's spend
 * and tokens, the peak/off-peak countdown, a per-model token trend, a
 * peak/off-peak split, and a 14-day heatmap. Data comes from the bundle's
 * Host routes `/dsh-pulse/state` and `/dsh-pulse/history`; the platform token
 * stays on the Host.
 */
window.__ModuleLoader__.load({
  id: '@local/dsh-pulse',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-pulse'
    const STATE_URL = '/dsh-pulse/state'
    const HISTORY_URL = '/dsh-pulse/history'
    const UPDATE_URL = '/dsh-pulse/update'
    const WORKSPACE_URL = '/dsh-pulse/workspaces'
    const HISTORY_REFRESH_MS = 10 * 60 * 1000
    const HISTORY_RETRY_MS = 60 * 1000
    const UPDATE_REFRESH_MS = 30 * 60 * 1000
    const REFRESH_MS = 120000
    const FETCH_TIMEOUT_MS = 20000
    const SESSION_LIST_MAX_VISIBLE = 5
    const SESSION_LIST_GAP = 5
    // Five rows: (0.62em × 1.35 line + 3px bar margin + 3px bar) × 5 + 4 gaps.
    const SESSION_SCROLL_MAX_HEIGHT = 'calc(4.185em + 50px)'
    const CARD_WIDTH = 264
    const USAGE_URL = 'https://platform.deepseek.com/usage'

    const STORAGE_POS = 'dsh.pulse.compact.position.v1'
    const STORAGE_COLLAPSED = 'dsh.pulse.compact.collapsed.v2'

    // ---------------------------------------------------------------- locale

    const ZH = {
      usagePage: '打开平台用量页',
      expToday: '今日',
      availableBalance: '可用余额',
      expToPeak: '距峰价',
      expToOffPeak: '距谷价',
      accessDenied: '无法访问 Pulse 数据（请检查 DSH 登录状态或权限）',
      noDeepSeekUsage: '今日暂无 DeepSeek 平台用量',
      toggleHint: '双击展开 / 收起',
      deepSeekScope: '仅统计 DeepSeek 平台用量',
      refresh: '刷新',
      refreshing: '刷新中…',
      expOffPeakShare: "谷价占比",
      expChartScale: '纵向为对数刻度',
      expPeakTime: "峰时",
      expOffPeakTime: "谷时",
      peakState: "PEAK",
      offPeakState: "OFF-PEAK",
      expSplitHint: '今日峰时 / 谷时的 tok、成本与有用量时长；时长只统计有 Token 消耗的小时桶',
      expHeatmapTitle: "近 14 天",
      heatmapTotal: "总计",
      heatmapAvg: "日均",
      expHeatmapHint: '最近 14 天每日 Token 热力图；格内 B/M/K 表示十亿/百万/千，琥珀=峰时、绿色=谷时，悬停查看当天 tok、成本与谷时占比',
      workspaceUsageTitle: "今日活跃会话",
      workspaceUsageEmpty: "今日暂无活跃会话",
      expNoModels: '暂无模型调用数据',
      expUpdated: '更新于',
      updateAvailable: "发现新版本",
      updateOpen: "查看更新内容",
      updateLocalHint: "本地开发版 · git pull",
      relUnder1: '不到1秒',
      rel5s: '5秒',
      rel30s: '30秒',
      rel1min: '1分钟',
      relJustNow: "刚刚",
      relHourUnit: "小时",
      relDayUnit: "天",
      relMinuteUnit: '分钟',
      relSecondUnit: '秒',
      relAgo: '前',
      lastData: '上次数据',
      loading: '读取中…',
      signedOut: '未登录 DeepSeek 账号',
      unauthorized: '登录已过期，请重新登录',
      network: '网络不可用',
      rateLimited: '平台限流，稍后刷新',
      accountUnavailable: '账号服务不可用',
      server: '平台暂时不可用',
      invalidResponse: '平台返回了无法识别的数据',
      pluginUnavailable: 'Pulse 服务未就绪，稍后自动重试',
    }

    const EN = {
      usagePage: 'Open platform usage page',
      expToday: 'Today',
      availableBalance: "Balance",
      expToPeak: 'To peak',
      expToOffPeak: 'To off-peak',
      accessDenied: 'Cannot access Pulse data (check your DSH login or permissions)',
      noDeepSeekUsage: 'No DeepSeek platform usage today',
      toggleHint: 'Double-click to expand or collapse',
      deepSeekScope: 'DeepSeek platform usage only',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      expOffPeakShare: "Off-peak",
      expChartScale: 'Logarithmic vertical scale',
      expPeakTime: "Peak",
      expOffPeakTime: "Off",
      peakState: "PEAK",
      offPeakState: "OFF-PEAK",
      expSplitHint: 'Peak/off-peak tokens and cost today; duration counts only hourly buckets with token usage',
      expHeatmapTitle: "14 days",
      heatmapTotal: "Total",
      heatmapAvg: "Avg",
      expHeatmapHint: 'Daily token heatmap for the last 14 days; B/M/K = billion/million/thousand, amber = peak, green = off-peak; hover a tile for its tokens, cost and off-peak share',
      workspaceUsageTitle: "Active sessions today",
      workspaceUsageEmpty: "No active sessions today",
      expNoModels: 'No model calls yet',
      expUpdated: 'Updated',
      updateAvailable: "Update available",
      updateOpen: "View release notes",
      updateLocalHint: "local dev · git pull",
      relUnder1: '<1s',
      rel5s: '5s',
      rel30s: '30s',
      rel1min: '1min',
      relJustNow: "just now",
      relHourUnit: " hr",
      relDayUnit: " d",
      relMinuteUnit: 'min',
      relSecondUnit: 's',
      relAgo: ' ago',
      lastData: 'last data',
      loading: 'Loading…',
      signedOut: 'DeepSeek account not signed in',
      unauthorized: 'Sign-in expired, sign in again',
      network: 'Network unavailable',
      rateLimited: 'Platform is rate limiting, try later',
      accountUnavailable: 'Account service unavailable',
      server: 'Platform temporarily unavailable',
      invalidResponse: 'Platform returned unreadable data',
      pluginUnavailable: 'Pulse service is not ready yet',
    }

    const JA = {
      usagePage: "プラットフォームの使用量ページを開く",
      expToday: "今日",
      availableBalance: "残高",
      expToPeak: "ピークまで",
      expToOffPeak: "オフピークまで",
      accessDenied: "Pulse データにアクセスできません（DSH のログインまたは権限を確認してください）",
      noDeepSeekUsage: "本日の DeepSeek プラットフォーム使用量はありません",
      toggleHint: "ダブルクリックで展開 / 折りたたみ",
      deepSeekScope: "DeepSeek プラットフォーム使用量のみ",
      refresh: "更新",
      refreshing: "更新中…",
      expOffPeakShare: "オフピーク割合",
      expChartScale: "縦軸は対数スケール",
      expPeakTime: "ピーク",
      expOffPeakTime: "オフ",
      peakState: "ピーク",
      offPeakState: "オフピーク",
      expSplitHint: "本日のピーク / オフピークのトークン、コスト、使用時間。時間はトークン使用のある時間帯のみ集計",
      expHeatmapTitle: "14 日間",
      heatmapTotal: "合計",
      heatmapAvg: "平均",
      expHeatmapHint: "直近 14 日の日別トークンヒートマップ。B/M/K は十億/百万/千、アンバー=ピーク、緑=オフピーク。タイルにカーソルを合わせるとトークン、コスト、オフピーク率を表示",
      workspaceUsageTitle: "今日のアクティブセッション",
      workspaceUsageEmpty: "今日のアクティブセッションはありません",
      expNoModels: "モデル呼び出しデータはありません",
      expUpdated: "更新",
      updateAvailable: "新しいバージョンがあります",
      updateOpen: "更新内容を見る",
      updateLocalHint: "ローカル開発版 · git pull",
      relUnder1: "1秒未満",
      rel5s: "5秒",
      rel30s: "30秒",
      rel1min: "1分",
      relJustNow: "たった今",
      relHourUnit: "時間",
      relDayUnit: "日",
      relMinuteUnit: "分",
      relSecondUnit: "秒",
      relAgo: "前",
      lastData: "前回データ",
      loading: "読み込み中…",
      signedOut: "DeepSeek アカウントにログインしていません",
      unauthorized: "ログインの有効期限が切れました。再ログインしてください",
      network: "ネットワークが利用できません",
      rateLimited: "プラットフォームの制限中です。後で更新してください",
      accountUnavailable: "アカウントサービスが利用できません",
      server: "プラットフォームは一時的に利用できません",
      invalidResponse: "プラットフォームから認識できないデータが返されました",
      pluginUnavailable: "Pulse サービスはまだ準備できていません",
    }

    const ES = {
      usagePage: "Abrir la página de uso de la plataforma",
      expToday: "Hoy",
      availableBalance: "Saldo",
      expToPeak: "Próximo pico",
      expToOffPeak: "Próximo valle",
      accessDenied: "No se puede acceder a los datos de Pulse (comprueba el inicio de sesión o los permisos de DSH)",
      noDeepSeekUsage: "Hoy no hay uso de la plataforma DeepSeek",
      toggleHint: "Doble clic para expandir o contraer",
      deepSeekScope: "Solo uso de la plataforma DeepSeek",
      refresh: "Actualizar",
      refreshing: "Actualizando…",
      expOffPeakShare: "Valle",
      expChartScale: "Escala vertical logarítmica",
      expPeakTime: "Pico",
      expOffPeakTime: "Valle",
      peakState: "PICO",
      offPeakState: "VALLE",
      expSplitHint: "Tokens, coste y tiempo de uso de hora pico / valle de hoy; el tiempo solo cuenta las franjas horarias con uso de tokens",
      expHeatmapTitle: "14 días",
      heatmapTotal: "Total",
      heatmapAvg: "Prom.",
      expHeatmapHint: "Mapa de calor diario de tokens de los últimos 14 días; B/M/K = mil millones/millones/miles; ámbar = pico, verde = valle; pasa el cursor para ver tokens, coste y proporción de valle",
      workspaceUsageTitle: "Sesiones activas hoy",
      workspaceUsageEmpty: "No hay sesiones activas hoy",
      expNoModels: "Aún no hay llamadas a modelos",
      expUpdated: "Actualizado",
      updateAvailable: "Actualización disponible",
      updateOpen: "Ver notas de la versión",
      updateLocalHint: "versión local · git pull",
      relUnder1: "<1 s",
      rel5s: "5 s",
      rel30s: "30 s",
      rel1min: "1 min",
      relJustNow: "ahora mismo",
      relHourUnit: " h",
      relDayUnit: " d",
      relMinuteUnit: " min",
      relSecondUnit: "s",
      relAgo: " atrás",
      lastData: "últimos datos",
      loading: "Cargando…",
      signedOut: "Cuenta de DeepSeek no iniciada",
      unauthorized: "Sesión caducada, inicia sesión de nuevo",
      network: "Red no disponible",
      rateLimited: "La plataforma está limitando; inténtalo más tarde",
      accountUnavailable: "Servicio de cuenta no disponible",
      server: "Plataforma temporalmente no disponible",
      invalidResponse: "La plataforma devolvió datos ilegibles",
      pluginUnavailable: "El servicio Pulse aún no está listo",
    }

    const FR = {
      usagePage: "Ouvrir la page d'utilisation de la plateforme",
      expToday: "Auj.",
      availableBalance: "Solde",
      expToPeak: "Prochain plein",
      expToOffPeak: "Prochain creux",
      accessDenied: "Impossible d’accéder aux données Pulse (vérifiez votre connexion ou vos autorisations DSH)",
      noDeepSeekUsage: "Aucune utilisation de la plateforme DeepSeek aujourd'hui",
      toggleHint: "Double-cliquez pour développer / réduire",
      deepSeekScope: "Utilisation de la plateforme DeepSeek uniquement",
      refresh: "Actualiser",
      refreshing: "Actualisation…",
      expOffPeakShare: "Part creux",
      expChartScale: "Échelle verticale logarithmique",
      expPeakTime: "Plein",
      expOffPeakTime: "Creux",
      peakState: "PLEIN",
      offPeakState: "CREUX",
      expSplitHint: "Tokens, coût et durée d'utilisation des heures pleines / creuses aujourd'hui ; la durée ne compte que les heures avec consommation de tokens",
      expHeatmapTitle: "14 jours",
      heatmapTotal: "Total",
      heatmapAvg: "Moy.",
      expHeatmapHint: "Carte de chaleur quotidienne des tokens sur 14 jours ; B/M/K = milliards/millions/milliers, ambre = heure pleine, vert = heure creuse ; survolez une case pour voir les tokens, le coût et la part des heures creuses",
      workspaceUsageTitle: "Sessions actives aujourd’hui",
      workspaceUsageEmpty: "Aucune session active aujourd’hui",
      expNoModels: "Aucun appel de modèle pour l'instant",
      expUpdated: "Mis à jour",
      updateAvailable: "Mise à jour disponible",
      updateOpen: "Voir les notes de version",
      updateLocalHint: "version locale · git pull",
      relUnder1: "<1 s",
      rel5s: "5 s",
      rel30s: "30 s",
      rel1min: "1 min",
      relJustNow: "à l'instant",
      relHourUnit: " h",
      relDayUnit: " j",
      relMinuteUnit: " min",
      relSecondUnit: "s",
      relAgo: " auparavant",
      lastData: "dernières données",
      loading: "Chargement…",
      signedOut: "Compte DeepSeek non connecté",
      unauthorized: "Session expirée, reconnectez-vous",
      network: "Réseau indisponible",
      rateLimited: "La plateforme limite les requêtes, réessayez plus tard",
      accountUnavailable: "Service de compte indisponible",
      server: "Plateforme temporairement indisponible",
      invalidResponse: "La plateforme a renvoyé des données illisibles",
      pluginUnavailable: "Le service Pulse n'est pas encore prêt",
    }

    const DE = {
      usagePage: "Nutzungsseite der Plattform öffnen",
      expToday: "Heute",
      availableBalance: "Guthaben",
      expToPeak: "Bis Hauptzeit",
      expToOffPeak: "Bis Nebenzeit",
      accessDenied: "Kein Zugriff auf die Pulse-Daten (DSH-Anmeldung oder Berechtigungen prüfen)",
      noDeepSeekUsage: "Heute keine DeepSeek-Plattformnutzung",
      toggleHint: "Doppelklick zum Ein-/Ausklappen",
      deepSeekScope: "Nur DeepSeek-Plattformnutzung",
      refresh: "Aktualisieren",
      refreshing: "Wird aktualisiert…",
      expOffPeakShare: "Nebenzeit",
      expChartScale: "Logarithmische vertikale Skala",
      expPeakTime: "Haupt",
      expOffPeakTime: "Neben",
      peakState: "HAUPT",
      offPeakState: "NEBEN",
      expSplitHint: "Tokens, Kosten und Nutzungsdauer der Haupt-/Nebenzeit heute; die Dauer zählt nur Stunden mit Token-Nutzung",
      expHeatmapTitle: "14 Tage",
      heatmapTotal: "Gesamt",
      heatmapAvg: "Ø",
      expHeatmapHint: "Tägliche Token-Heatmap der letzten 14 Tage; B/M/K = Milliarden/Millionen/Tausend, Bernstein = Hauptzeit, Grün = Nebenzeit; für Details zur Kachel zeigen",
      workspaceUsageTitle: "Heute aktive Sitzungen",
      workspaceUsageEmpty: "Heute keine aktiven Sitzungen",
      expNoModels: "Noch keine Modellaufrufe",
      expUpdated: "Aktualisiert",
      updateAvailable: "Update verfügbar",
      updateOpen: "Versionshinweise ansehen",
      updateLocalHint: "lokale Version · git pull",
      relUnder1: "<1 s",
      rel5s: "5 s",
      rel30s: "30 s",
      rel1min: "1 min",
      relJustNow: "gerade eben",
      relHourUnit: " Std.",
      relDayUnit: " T.",
      relMinuteUnit: " Min.",
      relSecondUnit: "s",
      relAgo: " zuvor",
      lastData: "letzte Daten",
      loading: "Wird geladen…",
      signedOut: "DeepSeek-Konto nicht angemeldet",
      unauthorized: "Anmeldung abgelaufen, bitte erneut anmelden",
      network: "Netzwerk nicht verfügbar",
      rateLimited: "Plattform begrenzt Anfragen, später erneut versuchen",
      accountUnavailable: "Kontodienst nicht verfügbar",
      server: "Plattform vorübergehend nicht verfügbar",
      invalidResponse: "Plattform lieferte unlesbare Daten",
      pluginUnavailable: "Pulse-Dienst noch nicht bereit",
    }

    const RU = {
      usagePage: "Открыть страницу использования платформы",
      expToday: "Сегодня",
      availableBalance: "Баланс",
      expToPeak: "До пика",
      expToOffPeak: "До непика",
      accessDenied: "Нет доступа к данным Pulse (проверьте вход или права в DSH)",
      noDeepSeekUsage: "Сегодня нет использования платформы DeepSeek",
      toggleHint: "Двойной щелчок — развернуть / свернуть",
      deepSeekScope: "Только использование платформы DeepSeek",
      refresh: "Обновить",
      refreshing: "Обновление…",
      expOffPeakShare: "Доля непика",
      expChartScale: "Логарифмическая вертикальная шкала",
      expPeakTime: "Пик",
      expOffPeakTime: "Непик",
      peakState: "ПИК",
      offPeakState: "НЕПИК",
      expSplitHint: "Токены, стоимость и время использования в пиковые/непиковые часы сегодня; время учитывает только часы с расходом токенов",
      expHeatmapTitle: "14 дней",
      heatmapTotal: "Всего",
      heatmapAvg: "Сред.",
      expHeatmapHint: "Ежедневная тепловая карта токенов за 14 дней; B/M/K = миллиарды/миллионы/тысячи, янтарный = пик, зелёный = непик; наведите на ячейку для токенов, стоимости и доли непика",
      workspaceUsageTitle: "Активные сессии сегодня",
      workspaceUsageEmpty: "Сегодня нет активных сессий",
      expNoModels: "Вызовов моделей пока нет",
      expUpdated: "Обновлено",
      updateAvailable: "Доступно обновление",
      updateOpen: "Открыть примечания к выпуску",
      updateLocalHint: "локальная версия · git pull",
      relUnder1: "<1 с",
      rel5s: "5 с",
      rel30s: "30 с",
      rel1min: "1 мин",
      relJustNow: "только что",
      relHourUnit: " ч",
      relDayUnit: " д",
      relMinuteUnit: " мин",
      relSecondUnit: "с",
      relAgo: " назад",
      lastData: "последние данные",
      loading: "Загрузка…",
      signedOut: "Аккаунт DeepSeek не авторизован",
      unauthorized: "Сеанс истёк, войдите снова",
      network: "Сеть недоступна",
      rateLimited: "Платформа ограничивает запросы, повторите позже",
      accountUnavailable: "Служба аккаунта недоступна",
      server: "Платформа временно недоступна",
      invalidResponse: "Платформа вернула нечитаемые данные",
      pluginUnavailable: "Служба Pulse ещё не готова",
    }

    const PT = {
      usagePage: "Abrir a página de uso da plataforma",
      expToday: "Hoje",
      availableBalance: "Saldo",
      expToPeak: "Até o pico",
      expToOffPeak: "Até fora de pico",
      accessDenied: "Não é possível acessar os dados do Pulse (verifique o login ou as permissões do DSH)",
      noDeepSeekUsage: "Nenhum uso da plataforma DeepSeek hoje",
      toggleHint: "Clique duas vezes para expandir / recolher",
      deepSeekScope: "Somente uso da plataforma DeepSeek",
      refresh: "Atualizar",
      refreshing: "Atualizando…",
      expOffPeakShare: "Fora de pico",
      expChartScale: "Escala vertical logarítmica",
      expPeakTime: "Pico",
      expOffPeakTime: "Fora",
      peakState: "PICO",
      offPeakState: "FORA",
      expSplitHint: "Tokens, custo e tempo de uso em pico/fora de pico hoje; o tempo conta apenas as horas com uso de tokens",
      expHeatmapTitle: "14 dias",
      heatmapTotal: "Total",
      heatmapAvg: "Méd.",
      expHeatmapHint: "Mapa de calor diário de tokens dos últimos 14 dias; B/M/K = bilhões/milhões/milhares, âmbar = pico, verde = fora de pico; passe o mouse para ver tokens, custo e proporção fora de pico",
      workspaceUsageTitle: "Sessões ativas hoje",
      workspaceUsageEmpty: "Nenhuma sessão ativa hoje",
      expNoModels: "Ainda não há chamadas de modelo",
      expUpdated: "Atualizado",
      updateAvailable: "Atualização disponível",
      updateOpen: "Ver notas da versão",
      updateLocalHint: "versão local · git pull",
      relUnder1: "<1 s",
      rel5s: "5 s",
      rel30s: "30 s",
      rel1min: "1 min",
      relJustNow: "agora mesmo",
      relHourUnit: " h",
      relDayUnit: " d",
      relMinuteUnit: " min",
      relSecondUnit: "s",
      relAgo: " atrás",
      lastData: "últimos dados",
      loading: "Carregando…",
      signedOut: "Conta DeepSeek não conectada",
      unauthorized: "Sessão expirada, entre novamente",
      network: "Rede indisponível",
      rateLimited: "A plataforma está limitando, tente mais tarde",
      accountUnavailable: "Serviço de conta indisponível",
      server: "Plataforma temporariamente indisponível",
      invalidResponse: "A plataforma retornou dados ilegíveis",
      pluginUnavailable: "O serviço Pulse ainda não está pronto",
    }

    const ALL_LOCALES = { zh: ZH, en: EN, ja: JA, es: ES, fr: FR, de: DE, ru: RU, pt: PT }

    const CSS = `
      .dsh-pulse-card {
        position: fixed;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        color: var(--dsw-alias-label-primary);
        font-family: inherit;
        font-size: var(--dsh-content-font-size, 14px);
        background: var(--dsw-alias-bg-overlay);
        background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 82%, transparent);
        border: .5px solid var(--dsw-alias-border-l1);
        box-shadow: var(--dsw-elevation-prominent, 0 14px 36px rgba(0, 0, 0, .18));
        backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%));
        -webkit-backdrop-filter: var(--dsw-menu-backdrop-filter, blur(40px) saturate(150%));
        user-select: none;
        cursor: grab;
        touch-action: none;
        pointer-events: auto;
        z-index: 1;
        transition: border-color .16s ease, box-shadow .16s ease;
      }
      .dsh-pulse-card:hover { border-color: var(--dsw-alias-border-l2); }
      .dsh-pulse-card[data-dragging="true"] { cursor: grabbing; transition: none; }
      .dsh-pulse-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .dsh-pulse-whale {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 22px;
        height: 22px;
        padding: 0;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: var(--dsw-alias-label-primary);
        opacity: .58;
        cursor: pointer;
        flex: none;
      }
      .dsh-pulse-whale:hover {
        opacity: 1;
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
      }
      .dsh-pulse-whale:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-pulse-refresh {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px;
        height: 20px;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--dsw-alias-label-secondary);
        opacity: .58;
        cursor: pointer;
        flex: none;
      }
      .dsh-pulse-refresh:hover {
        opacity: 1;
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 10%, transparent);
      }
      .dsh-pulse-refresh:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-pulse-refresh:disabled { opacity: .35; cursor: default; }
      .dsh-pulse-refresh[data-spinning="true"] svg { animation: dsh-pulse-spin .9s linear infinite; }
      @keyframes dsh-pulse-spin { to { transform: rotate(360deg); } }
      .dsh-pulse-toggle {
        position: absolute;
        width: 1px;
        height: 1px;
        margin: -1px;
        padding: 0;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
      }
      .dsh-pulse-toggle:focus-visible {
        top: 6px;
        right: 8px;
        width: auto;
        height: auto;
        margin: 0;
        padding: 2px 6px;
        overflow: visible;
        clip: auto;
        z-index: 5;
        border: .5px solid var(--dsw-alias-border-l2);
        border-radius: 6px;
        background: var(--dsw-alias-bg-overlay);
        color: var(--dsw-alias-label-primary);
        font-size: .7em;
      }
      .dsh-pulse-session-scroll {
        scrollbar-width: thin;
        scrollbar-color: color-mix(in srgb, var(--dsw-alias-label-primary) 28%, transparent) transparent;
        overscroll-behavior: contain;
      }
      .dsh-pulse-session-scroll::-webkit-scrollbar { width: 4px; }
      .dsh-pulse-session-scroll::-webkit-scrollbar-track { background: transparent; }
      .dsh-pulse-session-scroll::-webkit-scrollbar-thumb {
        border-radius: 4px;
        background: color-mix(in srgb, var(--dsw-alias-label-primary) 28%, transparent);
      }
      .dsh-pulse-session-scroll:focus-visible {
        outline: 2px solid var(--dsw-alias-brand-primary);
        outline-offset: 2px;
      }
      .dsh-pulse-update {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        flex-wrap: wrap;
        text-align: center;
        margin-top: 6px;
        padding: 4px 6px;
        border: 1px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 30%, transparent);
        border-radius: 6px;
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent);
        color: var(--dsw-alias-brand-primary);
        font-size: .64em;
        font-weight: 600;
        text-decoration: none;
        animation: dsh-pulse-update-in .5s ease both;
      }
      .dsh-pulse-update:hover {
        background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent);
      }
      .dsh-pulse-update:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
      .dsh-pulse-update-dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: currentColor;
        animation: dsh-pulse-update-pulse 1.8s ease-in-out infinite;
      }
      @keyframes dsh-pulse-update-in {
        from { opacity: 0; transform: translateY(4px); }
        to { opacity: 1; transform: translateY(0); }
      }
      @keyframes dsh-pulse-update-pulse {
        0%, 100% { opacity: .35; transform: scale(.85); }
        50% { opacity: 1; transform: scale(1.15); }
      }
      .dsh-pulse-coin {
        position: absolute;
        left: 56px;
        top: 46px;
        width: 20px;
        height: 20px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        border: 1px solid rgba(255, 241, 180, .85);
        background: radial-gradient(circle at 35% 28%, #fff7d6 0%, #f6cf62 38%, #d99a1c 72%, #9b6508 100%);
        box-shadow: 0 0 14px rgba(246, 207, 98, .55), inset 0 0 5px rgba(255, 255, 255, .7);
        color: #5a3b00;
        font-size: 11px;
        font-weight: 800;
        line-height: 1;
        z-index: 4;
        pointer-events: none;
        animation: dsh-pulse-coin-fly 2.1s cubic-bezier(.2, .7, .3, 1) forwards;
      }
      .dsh-pulse-balance-bump { animation: dsh-pulse-balance-glow 1.2s ease-out; }
      @keyframes dsh-pulse-coin-fly {
        0% { opacity: 0; transform: perspective(160px) translateY(4px) rotateY(0deg) scale(.55); }
        12% { opacity: 1; transform: perspective(160px) translateY(-4px) rotateY(80deg) scale(1); }
        55% { opacity: 1; transform: perspective(160px) translateY(-22px) rotateY(400deg) scale(1); }
        100% { opacity: 0; transform: perspective(160px) translateY(-34px) rotateY(720deg) scale(.9); }
      }
      @keyframes dsh-pulse-balance-glow {
        0% { text-shadow: none; }
        22% { text-shadow: 0 0 12px rgba(246, 207, 98, .6); }
        100% { text-shadow: none; }
      }
      .dsh-pulse-card--collapsed {
        background: var(--dsw-alias-bg-overlay);
        background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 60%, transparent);
        box-shadow: 0 4px 14px rgba(0, 0, 0, .10);
        backdrop-filter: blur(12px) saturate(130%);
        -webkit-backdrop-filter: blur(12px) saturate(130%);
      }
    `

    // ---------------------------------------------------------------- pricing

    const TZ_OFFSET_MS = 8 * 60 * 60 * 1000 // Asia/Shanghai has no DST.







    const BOUNDARIES = [[9, 0], [12, 0], [14, 0], [18, 0]]
    const HOLIDAYS = new Set([
      '2026-01-01', '2026-01-02',
      '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20', '2026-02-23',
      '2026-04-06',
      '2026-05-01', '2026-05-04', '2026-05-05',
      '2026-06-19',
      '2026-09-25',
      '2026-10-01', '2026-10-02', '2026-10-05', '2026-10-06', '2026-10-07',
      '2027-01-01',
      '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12',
      '2027-04-05',
      '2027-05-03', '2027-05-04', '2027-05-05',
      '2027-06-09',
      '2027-09-15',
      '2027-10-01', '2027-10-04', '2027-10-05', '2027-10-06', '2027-10-07',
    ])

    function beijingParts(ms) {
      const date = new Date(ms + TZ_OFFSET_MS)
      return {
        year: date.getUTCFullYear(),
        month: date.getUTCMonth() + 1,
        day: date.getUTCDate(),
        weekday: date.getUTCDay(),
        hour: date.getUTCHours(),
        minute: date.getUTCMinutes(),
      }
    }

    function dateKey(parts) {
      return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
    }

    function isHoliday(ms) {
      return HOLIDAYS.has(dateKey(beijingParts(ms)))
    }

    function isPeak(ms) {
      const parts = beijingParts(ms)
      if (parts.weekday === 0 || parts.weekday === 6 || isHoliday(ms)) return false
      const minutes = parts.hour * 60 + parts.minute
      return (minutes >= 540 && minutes < 720) || (minutes >= 840 && minutes < 1080)
    }

    function boundaryMs(year, month, day, hour, minute) {
      return Date.UTC(year, month - 1, day, hour, minute) - TZ_OFFSET_MS
    }

    function nextTransition(ms) {
      const parts = beijingParts(ms)
      for (let offset = 0; offset <= 16; offset += 1) {
        const day = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offset))
        const year = day.getUTCFullYear()
        const month = day.getUTCMonth() + 1
        const date = day.getUTCDate()
        for (const [hour, minute] of BOUNDARIES) {
          const candidate = boundaryMs(year, month, date, hour, minute)
          if (candidate > ms && isPeak(candidate - 1) !== isPeak(candidate)) return candidate
        }
      }
      return ms + 86400000
    }

    function priceState(ms) {
      const next = nextTransition(ms)
      return {
        peak: isPeak(ms),
        remaining: Math.max(0, next - ms),
        next,
      }
    }

    function compactRemainingText(remaining, t) {
      const days = t('relDayUnit').trim()
      const hoursUnit = t('relHourUnit').trim()
      const minutesUnit = t('relMinuteUnit').trim()
      if (remaining >= 86400000) {
        const dayCount = Math.floor(remaining / 86400000)
        const hours = Math.floor((remaining % 86400000) / 3600000)
        return `${dayCount}${days} ${hours}${hoursUnit}`
      }
      if (remaining >= 3600000) return `${Math.floor(remaining / 3600000)}${hoursUnit}`
      if (remaining >= 60000) return `${Math.max(1, Math.floor(remaining / 60000))}${minutesUnit}`
      return `${Math.max(0, Math.floor(remaining / 1000))}${t('relSecondUnit')}`
    }

    function relativeTime(ms, now, t) {
      const minutes = Math.floor(Math.max(0, now - ms) / 60000)
      if (minutes < 1) return t('relJustNow')
      if (minutes < 60) return `${minutes}${t('relMinuteUnit')}${t('relAgo')}`
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return `${hours}${t('relHourUnit')}${t('relAgo')}`
      return `${Math.floor(hours / 24)}${t('relDayUnit')}${t('relAgo')}`
    }

    function preciseCountdown(remaining, t) {
      const total = Math.max(0, Math.ceil(remaining / 1000))
      const days = Math.floor(total / 86400)
      const hours = String(Math.floor((total % 86400) / 3600)).padStart(2, '0')
      const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
      const seconds = String(total % 60).padStart(2, '0')
      return days > 0
        ? `${days}${t('relDayUnit').trim()} ${hours}:${minutes}:${seconds}`
        : `${hours}:${minutes}:${seconds}`
    }

    // ---------------------------------------------------------------- format

    function formatMoney(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }

    function compactMoneyText(scaled) {
      const precise = scaled.toPrecision(4)
      const decimalPart = precise.includes('.') ? precise.split('.')[1] : ''
      if (decimalPart.length > 2) return Number(scaled.toFixed(2)).toFixed(2)
      return precise
    }

    function formatCompactMoney(value, symbol) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      const abs = Math.abs(value)
      if (abs < 1000) return `${symbol}${formatMoney(value)}`
      const units = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
      for (let index = 0; index < units.length; index += 1) {
        const [size, unit] = units[index]
        if (abs < size) continue
        let scaled = value / size
        if (Math.abs(Number(scaled.toPrecision(4))) >= 1000 && index > 0) {
          const [largerSize, largerUnit] = units[index - 1]
          scaled = value / largerSize
          return `${symbol}${compactMoneyText(scaled)}${largerUnit}`
        }
        return `${symbol}${compactMoneyText(scaled)}${unit}`
      }
      return `${symbol}${formatMoney(value)}`
    }

    function formatTokens(value) {
      const tokens = Number(value)
      if (!Number.isFinite(tokens) || tokens <= 0) return '0'
      if (tokens >= 999_950_000_000) return `${(tokens / 1e12).toFixed(2)}T`
      if (tokens >= 999_950_000) return `${(tokens / 1e9).toFixed(2)}B`
      if (tokens >= 999_950) return `${(tokens / 1e6).toFixed(1)}M`
      if (tokens >= 1e3) return `${(tokens / 1e3).toFixed(1)}K`
      return String(Math.round(tokens))
    }

    function currencySymbol(currency) {
      return currency === 'USD' ? '$' : '¥'
    }

    function timeLabel(ms) {
      const date = new Date(ms + TZ_OFFSET_MS)
      const hours = String(date.getUTCHours()).padStart(2, '0')
      const minutes = String(date.getUTCMinutes()).padStart(2, '0')
      return `${hours}:${minutes}`
    }

    function errorText(code, t) {
      switch (code) {
        case 'signed-out': return t('signedOut')
        case 'unauthorized': return t('unauthorized')
        case 'network': return t('network')
        case 'rate-limited': return t('rateLimited')
        case 'account-unavailable': return t('accountUnavailable')
        case 'invalid-response': return t('invalidResponse')
        case 'forbidden': return t('accessDenied')
        case 'plugin-unavailable': return t('pluginUnavailable')
        default: return t('server')
      }
    }

    function httpErrorCode(response) {
      if (response.status === 401) return 'unauthorized'
      if (response.status === 403) return 'forbidden'
      if (response.status === 429) return 'rate-limited'
      if (response.status >= 500) return 'server'
      return 'plugin-unavailable'
    }

    // ---------------------------------------------------------------- storage

    function readStored(key, fallback) {
      try {
        const raw = window.localStorage.getItem(key)
        if (raw === null) return fallback
        const value = JSON.parse(raw)
        return value === null ? fallback : value
      } catch {
        return fallback
      }
    }

    function writeStored(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // A private or quota-limited context keeps the in-memory state only.
      }
    }

    // ---------------------------------------------------------------- artwork

    function LeafIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', 'aria-hidden': true },
        h('path', {
          d: 'M13 3C8.1 3 4.2 6.2 4.2 11c0 .5.1 1 .2 1.4 1.2-2.7 3.4-4.8 6.4-5.9-2.6 1.5-4.4 3.9-5 6.6.5.2 1 .2 1.5.2 4.8 0 8.1-3.9 8.1-8.6 0-.6-.1-1.2-.2-1.7H13z',
          fill: 'currentColor',
        }))
    }

    function ClockIcon() {
      return h('svg', { width: 12, height: 12, viewBox: '0 0 16 16', 'aria-hidden': true },
        h('circle', { cx: 8, cy: 8, r: 5.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }),
        h('path', {
          d: 'M8 4.9V8l2.1 1.2',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    function smoothPath(points) {
      if (points.length === 0) return ''
      if (points.length === 1) return `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`
      let path = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`
      for (let index = 0; index < points.length - 1; index += 1) {
        const p0 = points[index - 1] ?? points[index]
        const p1 = points[index]
        const p2 = points[index + 1]
        const p3 = points[index + 2] ?? p2
        const c1x = p1.x + (p2.x - p0.x) / 6
        const c1y = p1.y + (p2.y - p0.y) / 6
        const c2x = p2.x - (p3.x - p1.x) / 6
        const c2y = p2.y - (p3.y - p1.y) / 6
        path += `C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`
      }
      return path
    }

    // ---------------------------------------------------------------- card

    function clamp(value, min, max) {
      return Math.min(Math.max(value, min), max)
    }

    function cssPixels(value) {
      const raw = String(value ?? '').trim()
      if (raw === '') return Number.NaN
      const direct = Number.parseFloat(raw)
      if (Number.isFinite(direct)) return direct
      try {
        const parsed = CSSNumericValue.parse(raw).to('px').value
        return Number.isFinite(parsed) ? parsed : Number.NaN
      } catch {
        return Number.NaN
      }
    }

    function frameTopInset() {
      try {
        const root = document.documentElement
        const raw = window.getComputedStyle(root).getPropertyValue('--dsh-frame-overlay-top')
        // Windows Desktop computes this variable to `calc(40px + 20px)`;
        // parseFloat alone would turn that into NaN and drop the title-bar inset.
        const value = cssPixels(raw)
        if (Number.isFinite(value) && value > 0) return value
        // Keep the card out of the native title-bar drag region even if the
        // CSS variable is missing.
        return root.getAttribute('data-platform') === 'darwin' ? 68 : 0
      } catch {
        return 0
      }
    }

    function boundedPosition(left, top, root) {
      const rect = root.getBoundingClientRect()
      const minTop = frameTopInset() + 8
      return {
        left: clamp(left, 8, Math.max(8, window.innerWidth - rect.width - 8)),
        top: clamp(top, minTop, Math.max(minTop, window.innerHeight - rect.height - 8)),
      }
    }

    // Official DeepSeek mark (FISH_LOGO_PATH / viewBox from the Harness
    // primitives) for the Platform usage-page button.
    const FISH_LOGO_PATH = 'M22.9168 1.43018C22.6713 1.31018 22.5658 1.53918 22.4223 1.65519C22.3733 1.69269 22.3318 1.74169 22.2903 1.78669C21.9317 2.1697 21.5127 2.42121 20.9657 2.39121C20.1657 2.34621 19.4827 2.59771 18.8787 3.20973C18.7502 2.45521 18.3236 2.0047 17.6746 1.71569C17.3351 1.56568 16.9916 1.41518 16.7536 1.08867C16.5876 0.856163 16.5421 0.597155 16.4591 0.341647C16.4061 0.187643 16.3536 0.0301382 16.1761 0.00363739C15.9836 -0.0263635 15.9081 0.135141 15.8326 0.270145C15.5306 0.822162 15.4136 1.43018 15.4251 2.0462C15.4516 3.43174 16.0366 4.53527 17.1991 5.3203C17.3311 5.4103 17.3651 5.5003 17.3236 5.63181C17.2441 5.90231 17.1501 6.16482 17.0671 6.43533C17.0141 6.60784 16.9351 6.64584 16.7501 6.57033C16.1121 6.30383 15.5611 5.90931 15.074 5.4328C14.2475 4.63328 13.5 3.75075 12.568 3.05973C12.349 2.89822 12.13 2.74822 11.9034 2.60522C10.9524 1.68169 12.028 0.923165 12.277 0.833162C12.5375 0.739159 12.3675 0.41615 11.5259 0.42015C10.6844 0.42365 9.91439 0.705658 8.93286 1.08117C8.78935 1.13767 8.63835 1.17867 8.48384 1.21267C7.59332 1.04367 6.66829 1.00617 5.70226 1.11517C3.88321 1.31768 2.43016 2.1777 1.36213 3.64575C0.0790928 5.4103 -0.222916 7.41536 0.146595 9.50642C0.535106 11.7105 1.66014 13.535 3.38869 14.9616C5.18125 16.4406 7.24581 17.1657 9.60138 17.0266C11.0319 16.9441 12.6245 16.7526 14.421 15.2321C14.874 15.4576 15.3496 15.5476 16.1381 15.6151C16.7456 15.6716 17.3306 15.5851 17.7836 15.4911C18.4931 15.3411 18.4441 14.6841 18.1876 14.5636C16.1081 13.595 16.5646 13.9891 16.1496 13.67C17.2061 12.42 18.8202 10.1979 19.3182 7.17235C19.3672 6.83834 19.4297 6.36783 19.4222 6.09732C19.4182 5.93231 19.4562 5.86831 19.6447 5.84931C20.1657 5.78931 20.6712 5.64681 21.1357 5.3913C22.4833 4.65528 23.0268 3.44624 23.1548 1.9972C23.1738 1.77569 23.1508 1.54668 22.9168 1.43018ZM11.1749 14.4736C9.15936 12.889 8.18184 12.3675 7.77832 12.39C7.40081 12.4125 7.46881 12.8445 7.55182 13.126C7.63882 13.404 7.75182 13.5955 7.91033 13.8396C8.01983 14.0011 8.09533 14.2411 7.80083 14.4216C7.15181 14.8231 6.02327 14.2866 5.97027 14.2601C4.65673 13.4865 3.5587 12.4655 2.78467 11.069C2.03715 9.72493 1.60314 8.28289 1.53164 6.74384C1.51264 6.37233 1.62214 6.24082 1.99215 6.17332C2.47916 6.08332 2.98118 6.06432 3.46769 6.13582C5.52476 6.43633 7.27581 7.35586 8.74385 8.8129C9.58188 9.64243 10.2159 10.634 10.8689 11.6025C11.5634 12.631 12.3105 13.611 13.262 14.4146C13.598 14.6961 13.866 14.9101 14.1225 15.0681C13.349 15.1546 12.058 15.1731 11.1749 14.4746L11.1749 14.4736ZM12.141 8.25988C12.141 8.09488 12.273 7.96338 12.439 7.96338C12.4765 7.96338 12.5105 7.97088 12.541 7.98188C12.5825 7.99688 12.6205 8.01938 12.6505 8.05338C12.7035 8.10588 12.7335 8.18088 12.7335 8.25988C12.7335 8.42489 12.6015 8.55639 12.4355 8.55639C12.2695 8.55639 12.141 8.42489 12.141 8.25988ZM15.1415 9.79893C14.949 9.87793 14.7565 9.94544 14.5715 9.95294C14.2845 9.96794 13.9715 9.85143 13.8015 9.70893C13.5375 9.48742 13.3485 9.36342 13.2695 8.97691C13.2355 8.8119 13.2545 8.55639 13.2845 8.40989C13.3525 8.09438 13.277 7.89187 13.0545 7.70787C12.8735 7.55786 12.643 7.51636 12.39 7.51636C12.2955 7.51636 12.209 7.47486 12.1445 7.44136C12.039 7.38886 11.9519 7.25735 12.035 7.09585C12.0615 7.04335 12.19 6.91584 12.22 6.89334C12.5635 6.69784 12.9595 6.76184 13.326 6.90834C13.6655 7.04735 13.9225 7.30236 14.292 7.66287C14.6695 8.09838 14.7375 8.21838 14.9525 8.54539C15.1225 8.8009 15.277 9.06341 15.3831 9.36392C15.4471 9.55142 15.3641 9.70493 15.1415 9.79893Z'
    const FISH_LOGO_VIEWBOX = { width: 23.16, height: 17.04 }

    function RefreshIcon() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', 'aria-hidden': true },
        h('path', {
          d: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z',
          fill: 'currentColor',
          stroke: 'none',
        }))
    }

    function UpdateIcon() {
      return h('svg', { width: 11, height: 11, viewBox: '0 0 16 16', 'aria-hidden': true },
        h('path', {
          d: 'M8 12.5V4.2M4.5 7.7 8 4.2l3.5 3.5',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }))
    }

    function WhaleIcon(props) {
      const size = props.size ?? 16
      return h('svg', {
        width: size,
        height: size * FISH_LOGO_VIEWBOX.height / FISH_LOGO_VIEWBOX.width,
        viewBox: `0 0 ${FISH_LOGO_VIEWBOX.width} ${FISH_LOGO_VIEWBOX.height}`,
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      }, h('path', { d: FISH_LOGO_PATH, fill: 'currentColor' }))
    }

    function modelLabel(model) {
      const name = String(model ?? '').replace(/^deepseek-/, '')
      if (name === 'flash') return 'Flash'
      if (name === 'pro' || name === 'v4-pro') return 'V4 Pro'
      if (name === 'all' || name === '') return 'Tokens'
      return name.replace(/-/g, ' ').replace(/(^|\s)\S/g, (text) => text.toUpperCase())
    }

    function modelColor(model, index) {
      const name = String(model ?? '').toLowerCase()
      if (name.includes('flash')) return '#2dd4bf'
      if (name.includes('pro')) return '#818cf8'
      if (name.includes('reason')) return '#a78bfa'
      const palette = ['#60a5fa', '#fbbf24', '#f472b6', '#34d399', '#94a3b8']
      return palette[index % palette.length]
    }

    function hourPeakFlags(now) {
      const parts = beijingParts(now)
      const flags = new Array(24).fill(false)
      for (let hour = 0; hour < 24; hour += 1) {
        flags[hour] = isPeak(boundaryMs(parts.year, parts.month, parts.day, hour, 0))
      }
      return flags
    }

    function TokenTrendChart(props) {
      const series = Array.isArray(props.series) ? props.series : []
      const hourlyTokens = Array.isArray(props.hourlyTokens) ? props.hourlyTokens : []
      const peakFlags = props.peakFlags
      const highlightPeak = props.highlightPeak === true
      const t = props.t
      const offPeakShare = props.offPeakShare
      const width = 252
      const height = 40
      const baseline = height - 9
      const available = baseline - 3
      const hourWidth = width / 24
      const zoned = new Date(props.now + TZ_OFFSET_MS)
      const currentHour = Math.max(0, Math.min(23, zoned.getUTCHours()))
      const count = Math.max(2, currentHour + 1)

      const aggregate = []
      for (let hour = 0; hour < count; hour += 1) {
        aggregate.push(Number(hourlyTokens[hour]) || 0)
      }
      const models = series.map((entry, index) => {
        const raw = Array.isArray(entry.hourlyTokens) ? entry.hourlyTokens : []
        const values = []
        for (let hour = 0; hour < count; hour += 1) {
          values.push(Number(raw[hour]) || 0)
        }
        return {
          model: entry.model,
          label: modelLabel(entry.model),
          color: modelColor(entry.model, index),
          values,
          total: raw.reduce((sum, value) => sum + (Number(value) || 0), 0),
        }
      }).filter(model => model.total > 0)

      // A logarithmic shared scale keeps a small model visible next to a huge
      // one; the legend still carries the real token totals.
      const globalMax = Math.max(1, ...aggregate, ...models.flatMap(model => model.values))
      const logMax = Math.log1p(globalMax)
      const yFor = (value) => baseline - (Math.log1p(Math.max(0, value)) / logMax) * available

      const aggregatePoints = aggregate.map((value, hour) => ({ x: hour * hourWidth, y: yFor(value) }))
      const aggregateLine = smoothPath(aggregatePoints)
      const lastX = aggregatePoints[aggregatePoints.length - 1].x
      const area = `${aggregateLine}L${lastX},${baseline}L0,${baseline}Z`

      models.forEach((model) => {
        model.points = model.values.map((value, hour) => ({ x: hour * hourWidth, y: yFor(value) }))
        model.line = smoothPath(model.points)
        let lastIndex = 0
        for (let hour = 0; hour < model.values.length; hour += 1) {
          if (model.values[hour] > 0) lastIndex = hour
        }
        model.lastPoint = model.points[lastIndex]
      })

      const bands = []
      for (let hour = 0; hour < 24; hour += 1) {
        const kind = peakFlags[hour] ? 'peak' : 'off-peak'
        const last = bands[bands.length - 1]
        if (last !== undefined && last.kind === kind) last.to = hour + 1
        else bands.push({ kind, from: hour, to: hour + 1 })
      }

      return h('div', {
        style: { marginTop: 7 },
        title: t('expChartScale'),
      },
      h('svg', {
        width: '100%',
        height,
        viewBox: `0 0 ${width} ${height}`,
        preserveAspectRatio: 'none',
        'aria-hidden': true,
        style: { display: 'block', overflow: 'visible' },
      },
      h('defs', null,
        h('pattern', {
          id: 'dsh-pulse-token-dots',
          width: 4,
          height: 4,
          patternUnits: 'userSpaceOnUse',
        },
        h('circle', {
          cx: 2,
          cy: 2,
          r: 0.6,
          fill: '#818cf8',
          opacity: 0.24,
        }))),
      h('path', { d: area, fill: 'url(#dsh-pulse-token-dots)' }),
      models.map((model) => h('g', { key: model.model },
        h('path', {
          d: model.line,
          fill: 'none',
          style: { stroke: model.color },
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          opacity: 0.95,
        }),
        h('circle', {
          cx: model.lastPoint.x,
          cy: model.lastPoint.y,
          r: 3.4,
          fill: model.color,
          opacity: 0.16,
        }),
        h('circle', {
          cx: model.lastPoint.x,
          cy: model.lastPoint.y,
          r: 1.7,
          fill: model.color,
        }))),
      bands.map((band, index) => {
        const active = (band.kind === 'peak') === highlightPeak
        return h('rect', {
          key: `band-${index}`,
          x: band.from * hourWidth + 0.3,
          y: height - 5,
          width: Math.max(0.5, (band.to - band.from) * hourWidth - 0.6),
          height: 3,
          rx: 1.5,
          style: {
            fill: band.kind === 'peak'
              ? 'var(--dsw-alias-state-warn-primary)'
              : 'var(--dsw-alias-state-success-primary)',
          },
          opacity: active ? 0.5 : 0.16,
        })
      })),
      h('div', {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 2,
          fontSize: '0.6em',
          color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
          opacity: 0.8,
        },
      }, ['00', '06', '12', '18', '24'].map((label) => h('span', { key: label }, label))),
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 5,
        },
      },
      h('div', { style: { display: 'flex', alignItems: 'center', gap: 9, minWidth: 0, flexWrap: 'wrap' } },
        models.length > 0
          ? models.map((model) => h('span', {
            key: model.model,
            style: {
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: '0.68em',
              color: 'var(--dsw-alias-label-secondary)',
              whiteSpace: 'nowrap',
            },
          },
          h('span', {
            style: {
              width: 5,
              height: 5,
              borderRadius: 1.5,
              background: model.color,
              flex: 'none',
            },
          }),
          h('span', null, model.label),
          h('span', {
            style: {
              color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
              opacity: 0.8,
            },
          }, formatTokens(model.total))))
          : h('span', {
            style: { fontSize: '0.68em', color: 'var(--dsw-alias-label-secondary)' },
          }, t('expNoModels'))),
      h('span', {
        style: {
          fontSize: '0.68em',
          color: 'var(--dsw-alias-label-secondary)',
          whiteSpace: 'nowrap',
          flex: 'none',
        },
      }, `${t('expOffPeakShare')} ${offPeakShare}`)))
    }

    function WorkspaceUsage(props) {
      const t = props.t
      const usage = props.usage
      if (usage?.unavailable === true) return null
      const rows = []
      for (const workspace of Array.isArray(usage?.workspaces) ? usage.workspaces : []) {
        if (workspace === null || typeof workspace !== 'object') continue
        const sessions = Array.isArray(workspace.sessions) ? workspace.sessions : []
        if (sessions.length === 0) {
          const tokens = Number(workspace.tokens) || 0
          if (tokens > 0) rows.push({ id: workspace.id ?? workspace.title, title: workspace.title ?? 'Workspace', tokens })
          continue
        }
        for (const session of sessions) {
          if (session === null || typeof session !== 'object') continue
          const tokens = Number(session.tokens) || 0
          if (tokens <= 0) continue
          rows.push({
            id: session.id ?? session.title,
            title: session.title ?? session.id ?? 'Session',
            tokens,
          })
        }
      }
      rows.sort((left, right) => right.tokens - left.tokens)
      const max = Math.max(1, ...rows.map(row => Number(row.tokens) || 0))
      return h('div', { style: { marginTop: 8 } },
        h('div', {
          style: {
            display: 'flex',
            alignItems: 'baseline',
            gap: 6,
          },
        },
        h('span', {
          style: { fontSize: '0.68em', fontWeight: 600, color: 'var(--dsw-alias-label-secondary)' },
        }, t('workspaceUsageTitle')),
        rows.length > 0
          ? h('span', {
            style: {
              fontSize: '0.58em',
              color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
              fontVariantNumeric: 'tabular-nums',
            },
          }, `· ${rows.length}`)
          : null),
        rows.length === 0
          ? h('div', {
            style: {
              marginTop: 4,
              fontSize: '0.62em',
              color: 'var(--dsw-alias-label-secondary)',
              opacity: 0.75,
            },
          }, t('workspaceUsageEmpty'))
          : h('div', {
            className: 'dsh-pulse-session-scroll',
            'data-no-drag': true,
            tabIndex: rows.length > SESSION_LIST_MAX_VISIBLE ? 0 : undefined,
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: SESSION_LIST_GAP,
              marginTop: 5,
              maxHeight: SESSION_SCROLL_MAX_HEIGHT,
              overflowY: 'auto',
              overflowX: 'hidden',
              paddingRight: rows.length > SESSION_LIST_MAX_VISIBLE ? 4 : 0,
              lineHeight: 1.35,
            },
          }, rows.map((row) => {
            const tokens = Number(row.tokens) || 0
            const label = String(row.title ?? 'Session')
            return h('div', {
              key: String(row.id ?? label),
              className: 'dsh-pulse-session-card',
              style: { flex: '0 0 auto' },
            },
            h('div', {
              style: {
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto',
                columnGap: 6,
                alignItems: 'baseline',
              },
            },
            h('span', {
              title: label,
              style: {
                fontSize: '0.62em',
                color: 'var(--dsw-alias-label-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              },
            }, label),
            h('span', {
              style: {
                fontSize: '0.62em',
                fontWeight: 600,
                color: 'var(--dsw-alias-label-primary)',
                fontVariantNumeric: 'tabular-nums',
                whiteSpace: 'nowrap',
              },
            }, `${formatTokens(tokens)} tok`)),
            h('div', {
              style: {
                height: 3,
                marginTop: 3,
                borderRadius: 2,
                overflow: 'hidden',
                background: 'color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent)',
              },
            },
            h('div', {
              style: {
                width: `${Math.max(4, tokens / max * 100)}%`,
                height: '100%',
                borderRadius: 2,
                background: 'linear-gradient(90deg, var(--dsw-alias-brand-primary), var(--dsw-alias-state-success-primary))',
                opacity: 0.8,
                transition: 'width .5s ease',
              },
            })))
          })))
    }

    function UsageHeatmap(props) {
      const days = Array.isArray(props.days) ? props.days : []
      const t = props.t
      const symbol = props.symbol
      const costUnavailable = props.costUnavailable === true
      const [active, setActive] = React.useState(() => days.length - 1)
      const rows = React.useMemo(() => days.map((day) => {
        const parts = String(day.dayKey).split('-').map(Number)
        const year = parts[0] || 1970
        const month = parts[1] || 1
        const date = parts[2] || 1
        const hourly = Array.isArray(day.hourlyTokens) ? day.hourlyTokens : []
        let peak = 0
        let total = 0
        for (let hour = 0; hour < 24; hour += 1) {
          const value = Number(hourly[hour]) || 0
          total += value
          if (isPeak(boundaryMs(year, month, date, hour, 0))) peak += value
        }
        const tokens = Number(day.tokens) || total
        const unit = tokens >= 1_000_000_000 ? 'B' : tokens >= 1_000_000 ? 'M' : tokens > 0 ? 'K' : null
        const weekday = new Date(`${day.dayKey}T00:00:00Z`).getUTCDay()
        return {
          day,
          tokens,
          unit,
          failed: day.failed === true,
          share: total > 0 ? peak / total : 0,
          weekend: weekday === 0 || weekday === 6,
          label: `${String(month).padStart(2, '0')}/${String(date).padStart(2, '0')}`,
          dayLabel: String(date),
        }
      }), [days])
      React.useEffect(() => {
        setActive((value) => Math.min(value, Math.max(0, rows.length - 1)))
      }, [rows.length])
      const max = React.useMemo(
        () => Math.max(1, ...rows.map(row => row.tokens)),
        [rows],
      )
      const logMax = Math.log1p(max)
      const availableRows = rows.filter(row => !row.failed)
      const totalTokens = availableRows.reduce((sum, row) => sum + row.tokens, 0)
      const totalCost = availableRows.reduce((sum, row) => sum + (Number(row.day.cost) || 0), 0)
      const avgTokens = availableRows.length > 0 ? totalTokens / availableRows.length : 0
      const avgCost = availableRows.length > 0 ? totalCost / availableRows.length : 0
      const [showAvg, setShowAvg] = React.useState(false)
      React.useEffect(() => {
        const timer = window.setInterval(() => setShowAvg((value) => !value), 5000)
        return () => window.clearInterval(timer)
      }, [])
      const activeRow = rows[Math.max(0, Math.min(active, rows.length - 1))] ?? null

      const metricLayers = [false, true].flatMap((avg) => {
        const active = showAvg === avg
        const hidden = active ? undefined : 'true'
        const fade = { opacity: active ? 1 : 0, transition: 'opacity 320ms ease' }
        return [
          h('span', {
            key: avg ? 'avg-label' : 'total-label',
            'aria-hidden': hidden,
            style: { ...fade, gridColumn: 1, gridRow: 1, color: 'var(--dsw-alias-label-secondary)' },
          }, t(avg ? 'heatmapAvg' : 'heatmapTotal')),
          h('span', {
            key: avg ? 'avg-value' : 'total-value',
            'aria-hidden': hidden,
            style: {
              ...fade,
              gridColumn: 2,
              gridRow: 1,
              display: 'flex',
              alignItems: 'baseline',
              gap: '0.35em',
            },
          },
          h('span', {
            style: { color: 'var(--dsw-alias-brand-primary)', fontWeight: 600 },
          }, costUnavailable ? '—' : formatCompactMoney(avg ? avgCost : totalCost, symbol)),
          h('span', {
            style: { color: 'var(--dsw-alias-label-secondary)' },
          }, `· ${formatTokens(avg ? avgTokens : totalTokens)} tok`)),
        ]
      })

      return h('div', { style: { marginTop: 8 }, title: t('expHeatmapHint') },
        h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: 'max-content max-content',
            columnGap: '0.35em',
            alignItems: 'baseline',
            height: '1.6em',
            fontSize: '0.68em',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            cursor: 'pointer',
          },
          title: `${t('heatmapTotal')} / ${t('heatmapAvg')}`,
          role: 'button',
          tabIndex: 0,
          'aria-label': `${t('heatmapTotal')} / ${t('heatmapAvg')}`,
          'aria-pressed': showAvg,
          onKeyDown: (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return
            event.preventDefault()
            setShowAvg((value) => !value)
          },
          onClick: () => setShowAvg((value) => !value),
        }, metricLayers),
        h('div', {
          style: {
            display: 'grid',
            gridTemplateColumns: 'repeat(14, 1fr)',
            gap: 2,
            marginTop: 4,
          },
        },
        rows.map((row, index) => {
          const ratio = Math.max(0, Math.min(1, row.share))
          const sharePercent = Math.round(ratio * 100)
          const alpha = row.tokens > 0
            ? Math.round((0.16 + 0.7 * (Math.log1p(row.tokens) / logMax)) * 100)
            : 6
          const background = row.tokens > 0
            ? `linear-gradient(90deg, color-mix(in srgb, var(--dsw-alias-state-warn-primary) ${alpha}%, transparent) 0%, color-mix(in srgb, var(--dsw-alias-state-warn-primary) ${alpha}%, transparent) ${sharePercent}%, color-mix(in srgb, var(--dsw-alias-state-success-primary) ${alpha}%, transparent) ${sharePercent}%, color-mix(in srgb, var(--dsw-alias-state-success-primary) ${alpha}%, transparent) 100%)`
            : `color-mix(in srgb, var(--dsw-alias-label-primary) ${alpha}%, transparent)`
          return h('div', {
            key: row.day.dayKey,
            onMouseEnter: () => setActive(index),
            onFocus: () => setActive(index),
            tabIndex: 0,
            'aria-label': `${row.label}: ${formatTokens(row.tokens)} tok, ${symbol}${formatMoney(row.day.cost ?? 0)}`,
            style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 },
          },
          h('div', {
            style: {
              width: '100%',
              height: 16,
              borderRadius: 3,
              background,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: index === active ? '0 0 0 1px var(--dsw-alias-brand-primary)' : 'none',
            },
          }, row.unit
            ? h('span', {
              style: {
                fontSize: '0.42em',
                fontWeight: 600,
                color: 'var(--dsw-alias-label-primary)',
                opacity: 0.85,
                lineHeight: 1,
              },
            }, row.unit)
            : null),
          h('span', {
            style: {
              fontSize: '0.42em',
              color: index === rows.length - 1
                ? 'var(--dsw-alias-brand-primary)'
                : 'var(--dsw-alias-label-secondary)',
              opacity: 0.8,
              fontVariantNumeric: 'tabular-nums',
            },
          }, row.dayLabel),
          h('span', {
            'aria-hidden': true,
            style: {
              width: 2,
              height: 2,
              marginTop: 1,
              borderRadius: 1,
              background: 'var(--dsw-alias-label-secondary)',
              opacity: row.weekend ? 0.55 : 0,
            },
          }))
        })),
        activeRow
          ? h('div', {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              gap: 6,
              marginTop: 4,
              fontSize: '0.62em',
              color: 'var(--dsw-alias-label-secondary)',
            },
          },
          h('span', {
            style: { fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
          }, activeRow.label),
          h('span', {
            style: { color: 'var(--dsw-alias-brand-primary)', fontVariantNumeric: 'tabular-nums' },
          }, costUnavailable ? '—' : `${symbol}${formatMoney(activeRow.day.cost ?? 0)}`),
          h('span', { style: { fontVariantNumeric: 'tabular-nums' } },
            `${formatTokens(activeRow.tokens)} tok`),
          h('span', { style: { flex: 1 } }),
          h('span', {
            style: {
              color: 'var(--dsw-alias-state-success-primary)',
              fontWeight: 600,
              whiteSpace: 'nowrap',
            },
          }, `${t('expOffPeakTime')} ${Math.round((1 - activeRow.share) * 100)}%`))
          : null)
    }

    function PulseCard(props) {
      const t = props.t
      const [snapshot, setSnapshot] = React.useState(null)
      const [history, setHistory] = React.useState(null)
      const historyFetchedAt = React.useRef(0)
      const [historyIssue, setHistoryIssue] = React.useState(null)
      const [historyCostUnavailable, setHistoryCostUnavailable] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [updateInfo, setUpdateInfo] = React.useState(null)
      const [workspaceUsage, setWorkspaceUsage] = React.useState(null)
      const [now, setNow] = React.useState(() => Date.now())
      const [collapsed, setCollapsed] = React.useState(() => readStored(STORAGE_COLLAPSED, true) === true)
      const [position, setPosition] = React.useState(() => {
        const stored = readStored(STORAGE_POS, null)
        if (stored === null || typeof stored !== 'object') return null
        if (typeof stored.left !== 'number' || typeof stored.top !== 'number') return null
        const minTop = frameTopInset() + 8
        return { left: stored.left, top: Math.max(stored.top, minTop) }
      })
      const rootRef = React.useRef(null)
      const positionRef = React.useRef(position)
      const dragRef = React.useRef(null)
      const lastTapRef = React.useRef(null)
      const refreshRef = React.useRef({ state: null, history: null, workspaces: null, update: null })
      const [refreshing, setRefreshing] = React.useState(false)
      const [balanceBump, setBalanceBump] = React.useState(0)
      const lastBalanceRef = React.useRef(null)
      const [dragging, setDragging] = React.useState(false)
      const [accountVersion, setAccountVersion] = React.useState(null)
      const accountVersionRef = React.useRef(null)
      const stateSeqRef = React.useRef(0)
      const historySeqRef = React.useRef(0)
      const workspaceSeqRef = React.useRef(0)
      const todayKey = dateKey(beijingParts(now))
      const lastDayRef = React.useRef(todayKey)

      const adoptAccountVersion = React.useCallback((version) => {
        if (typeof version !== 'number' || !Number.isFinite(version)) return
        const previous = accountVersionRef.current
        if (previous === version) return
        accountVersionRef.current = version
        if (previous === null) return
        historySeqRef.current += 1
        workspaceSeqRef.current += 1
        historyFetchedAt.current = 0
        setSnapshot(null)
        setHistory(null)
        setHistoryIssue(null)
        setHistoryCostUnavailable(false)
        setWorkspaceUsage(null)
        setAccountVersion(version)
      }, [])

      React.useEffect(() => { positionRef.current = position }, [position])

      React.useEffect(() => {
        let cancelled = false
        const check = async () => {
          try {
            const response = await fetch(UPDATE_URL, {
              cache: 'no-store',
              headers: { accept: 'application/json' },
              signal: AbortSignal.timeout(10000),
            })
            if (!response.ok) return
            const body = await response.json()
            if (!cancelled && body?.ok && body.updateAvailable) {
              setUpdateInfo({
                current: body.current,
                latest: body.latest,
                url: body.url,
              })
            }
          } catch {
            // Version checks are best-effort and stay silent.
          }
        }
        const firstTimer = window.setTimeout(() => { void check() }, 2500)
        const timer = window.setInterval(() => { void check() }, UPDATE_REFRESH_MS)
        const onVisible = () => {
          if (document.visibilityState === 'visible') void check()
        }
        refreshRef.current.update = () => check()
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          cancelled = true
          window.clearTimeout(firstTimer)
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
          refreshRef.current.update = null
        }
      }, [])

        React.useEffect(() => {
        const current = snapshot?.balance
        if (typeof current !== 'number' || !Number.isFinite(current)) return
        const previous = lastBalanceRef.current
        lastBalanceRef.current = current
        if (previous !== null && current > previous + 0.005) {
          setBalanceBump((value) => value + 1)
        }
      }, [snapshot?.balance])

      React.useEffect(() => {
        let alive = true
        const load = async (force = false) => {
          const seq = ++stateSeqRef.current
          try {
            const response = await fetch(force ? `${STATE_URL}?refresh=1` : STATE_URL, {
              cache: 'no-store',
              signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            })
            let body = null
            if ((response.headers.get('content-type') ?? '').includes('application/json')) {
              try {
                body = await response.json()
              } catch {
                body = null
              }
            }
            if (!alive || seq !== stateSeqRef.current) return
            if (body === null || typeof body !== 'object') {
              setError(httpErrorCode(response))
              return
            }
            adoptAccountVersion(body.accountVersion)
            if (body.ok === true && body.data) {
              setSnapshot(body.data)
              setError(null)
            } else {
              setError(body?.error?.code ?? (response.ok ? 'server' : httpErrorCode(response)))
              if (body?.stale) setSnapshot(body.stale)
            }
          } catch {
            if (alive && seq === stateSeqRef.current) setError('network')
          }
        }
        refreshRef.current.state = () => load(true)
        void load()
        const timer = window.setInterval(() => { void load() }, REFRESH_MS)
        const onVisible = () => {
          if (document.visibilityState === 'visible') void load()
        }
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          alive = false
          refreshRef.current.state = null
          window.clearInterval(timer)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [adoptAccountVersion])

      React.useEffect(() => {
        if (collapsed) return undefined
        let alive = true
        let retryTimer = null
        const clearRetry = () => {
          if (retryTimer === null) return
          window.clearTimeout(retryTimer)
          retryTimer = null
        }
        const scheduleRetry = () => {
          if (!alive) return
          clearRetry()
          retryTimer = window.setTimeout(() => {
            retryTimer = null
            void loadHistory()
          }, HISTORY_RETRY_MS)
        }
        const loadHistory = async (force = false) => {
          const seq = ++historySeqRef.current
          clearRetry()
          try {
            const response = await fetch(force ? `${HISTORY_URL}?refresh=1` : HISTORY_URL, {
              cache: 'no-store',
              signal: AbortSignal.timeout(45000),
            })
            let body = null
            try {
              body = await response.json()
            } catch {
              body = null
            }
            if (!alive || seq !== historySeqRef.current) return
            if (!response.ok || body === null || body.ok !== true || !Array.isArray(body.days)) {
              setHistoryIssue(body?.error?.code ?? (response.ok ? 'server' : httpErrorCode(response)))
              scheduleRetry()
              return
            }
            setHistory(body.days)
            historyFetchedAt.current = Date.now()
            setHistoryCostUnavailable(body.costUnavailable === true)
            if (body.partial === true) {
              setHistoryIssue(body.partialError ?? 'network')
              scheduleRetry()
            } else {
              setHistoryIssue(null)
              clearRetry()
            }
          } catch {
            if (!alive || seq !== historySeqRef.current) return
            setHistoryIssue('network')
            scheduleRetry()
          }
        }
        refreshRef.current.history = () => loadHistory(true)
        if (history === null
          || historyIssue !== null
          || Date.now() - historyFetchedAt.current >= HISTORY_REFRESH_MS) {
          void loadHistory()
        }
        const timer = window.setInterval(() => { void loadHistory() }, HISTORY_REFRESH_MS)
        return () => {
          alive = false
          clearRetry()
          refreshRef.current.history = null
          window.clearInterval(timer)
        }
      }, [collapsed, accountVersion])

      React.useEffect(() => {
        if (collapsed) return undefined
        let alive = true
        const load = async (force = false) => {
          const seq = ++workspaceSeqRef.current
          try {
            const response = await fetch(force ? `${WORKSPACE_URL}?refresh=1` : WORKSPACE_URL, {
              cache: 'no-store',
              signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
            })
            let body = null
            try {
              body = await response.json()
            } catch {
              body = null
            }
            if (!alive || seq !== workspaceSeqRef.current) return
            if (response.ok && body?.ok === true && Array.isArray(body.workspaces)) {
              setWorkspaceUsage(body)
            }
          } catch {
            // Workspace usage is supplementary; keep the rest of the card alive.
          }
        }
        refreshRef.current.workspaces = () => load(true)
        if (workspaceUsage === null) void load()
        const timer = window.setInterval(() => { void load() }, REFRESH_MS)
        return () => {
          alive = false
          refreshRef.current.workspaces = null
          window.clearInterval(timer)
        }
      }, [collapsed, accountVersion])

      React.useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000)
        return () => window.clearInterval(timer)
      }, [])

      // Keep a persisted card on screen after a window or monitor change.
      React.useEffect(() => {
        const root = rootRef.current
        if (root === null || positionRef.current === null) return
        const current = positionRef.current
        const next = boundedPosition(current.left, current.top, root)
        if (next.left !== current.left || next.top !== current.top) {
          positionRef.current = next
          setPosition(next)
          writeStored(STORAGE_POS, next)
        }
      }, [collapsed, error])

      React.useEffect(() => {
        const onResize = () => {
          const root = rootRef.current
          const current = positionRef.current
          if (root === null || current === null) return
          const next = boundedPosition(current.left, current.top, root)
          if (next.left !== current.left || next.top !== current.top) {
            positionRef.current = next
            setPosition(next)
            writeStored(STORAGE_POS, next)
          }
        }
        window.addEventListener('resize', onResize)
        return () => window.removeEventListener('resize', onResize)
      }, [])

      React.useEffect(() => {
        const root = rootRef.current
        if (root === null || typeof window.ResizeObserver !== 'function') return undefined
        let frame = null
        const observer = new window.ResizeObserver(() => {
          if (frame !== null) return
          frame = window.requestAnimationFrame(() => {
            frame = null
            const current = positionRef.current
            if (current === null) return
            const next = boundedPosition(current.left, current.top, root)
            if (next.left !== current.left || next.top !== current.top) {
              positionRef.current = next
              setPosition(next)
              writeStored(STORAGE_POS, next)
            }
          })
        })
        observer.observe(root)
        return () => {
          if (frame !== null) window.cancelAnimationFrame(frame)
          observer.disconnect()
        }
      }, [])

      const toggleCollapsed = React.useCallback(() => {
        setCollapsed((value) => {
          const next = !value
          writeStored(STORAGE_COLLAPSED, next)
          return next
        })
      }, [])

      const refreshNow = React.useCallback(async () => {
        if (refreshing) return
        const actions = refreshRef.current
        const tasks = []
        if (typeof actions.state === 'function') tasks.push(actions.state())
        if (!collapsed && typeof actions.history === 'function') tasks.push(actions.history())
        if (!collapsed && typeof actions.workspaces === 'function') tasks.push(actions.workspaces())
        if (typeof actions.update === 'function') void actions.update()
        if (tasks.length === 0) return
        setRefreshing(true)
        setNow(Date.now())
        try {
          await Promise.allSettled(tasks)
        } finally {
          setRefreshing(false)
        }
      }, [collapsed, refreshing])

      React.useEffect(() => {
        if (lastDayRef.current === todayKey) return
        lastDayRef.current = todayKey
        setSnapshot(null)
        setHistory(null)
        setHistoryIssue(null)
        setHistoryCostUnavailable(false)
        setWorkspaceUsage(null)
        setError(null)
        historyFetchedAt.current = 0
        void refreshRef.current.state?.()
        if (!collapsed) {
          void refreshRef.current.history?.()
          void refreshRef.current.workspaces?.()
        }
      }, [todayKey, collapsed])

      const openUsagePage = React.useCallback(() => {
        const url = snapshot?.usageUrl ?? USAGE_URL
        window.open(url, '_blank', 'noopener,noreferrer')
      }, [snapshot])

      const onPointerDown = React.useCallback((event) => {
        if (event.button !== 0) return
        if (event.target instanceof Element
          && event.target.closest('button, a, [data-no-drag]') !== null) return
        const root = rootRef.current
        if (root === null) return
        const now = Date.now()
        const lastTap = lastTapRef.current
        if (lastTap !== null
          && now - lastTap.time < 350
          && Math.hypot(event.clientX - lastTap.x, event.clientY - lastTap.y) < 6) {
          lastTapRef.current = null
          toggleCollapsed()
          return
        }
        lastTapRef.current = { time: now, x: event.clientX, y: event.clientY }
        const rect = root.getBoundingClientRect()
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          left: rect.left,
          top: rect.top,
          moved: false,
        }
        try {
          root.setPointerCapture(event.pointerId)
        } catch {
          // Some engines refuse capture for a vanishing pointer; dragging still
          // works through the pointer events that do arrive.
        }
        event.preventDefault()
      }, [toggleCollapsed])

      const onPointerMove = React.useCallback((event) => {
        const drag = dragRef.current
        if (drag === null || drag.pointerId !== event.pointerId) return
        const dx = event.clientX - drag.startX
        const dy = event.clientY - drag.startY
        if (!drag.moved && Math.hypot(dx, dy) < 3) return
        if (!drag.moved) {
          drag.moved = true
          setDragging(true)
        }
        const root = rootRef.current
        if (root === null) return
        const next = boundedPosition(drag.left + dx, drag.top + dy, root)
        positionRef.current = next
        setPosition(next)
      }, [])

      const finishDrag = React.useCallback(() => {
        const drag = dragRef.current
        if (drag === null) return
        dragRef.current = null
        setDragging(false)
        if (drag.moved) writeStored(STORAGE_POS, positionRef.current)
      }, [])

      const onKeyDown = React.useCallback((event) => {
        if (event.target !== event.currentTarget) return
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        toggleCollapsed()
      }, [toggleCollapsed])

      const state = priceState(now)
      const peak = state.peak
      const symbol = currencySymbol(snapshot?.currency)
      const hasData = snapshot !== null
      const hasTodayData = hasData
        && (typeof snapshot.dayKey === 'string'
          ? snapshot.dayKey === todayKey
          : Number.isFinite(Number(snapshot.updatedAt))
            && dateKey(beijingParts(Number(snapshot.updatedAt))) === todayKey)
      const stale = hasData && error !== null
      const balanceValue = hasData ? formatMoney(snapshot.balance) : '—'
      const balanceText = hasData ? formatCompactMoney(snapshot.balance, symbol) : '—'
      const balanceSecondaryFontSize = '1em'
      const costValue = hasTodayData ? formatMoney(snapshot.today?.cost ?? 0) : '—'
      const costText = hasTodayData ? formatCompactMoney(snapshot.today?.cost ?? 0, symbol) : '—'
      const tokensValue = hasTodayData ? formatTokens(snapshot.today?.tokens ?? 0) : '—'
      const noDeepSeekUsage = hasTodayData
        && (Number(snapshot.today?.tokens) || 0) === 0
        && (Number(snapshot.today?.cost) || 0) === 0
      const heatmapDays = history === null
        ? null
        : (() => {
          const next = history.map((day) => (hasTodayData && day.dayKey === todayKey
            ? {
              ...day,
              tokens: Number(snapshot?.today?.tokens) || 0,
              cost: Number(snapshot?.today?.cost) || 0,
              hourlyTokens: Array.isArray(snapshot?.hourlyTokens) ? snapshot.hourlyTokens : [],
              failed: false,
            }
            : day))
          if (hasTodayData && !next.some((day) => day.dayKey === todayKey)) {
            next.push({
              dayKey: todayKey,
              tokens: Number(snapshot?.today?.tokens) || 0,
              cost: Number(snapshot?.today?.cost) || 0,
              hourlyTokens: Array.isArray(snapshot?.hourlyTokens) ? snapshot.hourlyTokens : [],
            })
            while (next.length > 14) next.shift()
          }
          return next
        })()
      const peakFlags = hourPeakFlags(now)
      const modelSeries = hasTodayData
        ? (Array.isArray(snapshot.hourlyModels) && snapshot.hourlyModels.length > 0
          ? snapshot.hourlyModels
          : [{ model: 'all', hourlyTokens: snapshot.hourlyTokens ?? [] }])
        : []
      let chartTotal = 0
      let chartPeakTotal = 0
      for (const entry of modelSeries) {
        const values = Array.isArray(entry.hourlyTokens) ? entry.hourlyTokens : []
        for (let hour = 0; hour < 24; hour += 1) {
          const value = Number(values[hour]) || 0
          chartTotal += value
          if (peakFlags[hour]) chartPeakTotal += value
        }
      }
      const hasChartData = hasTodayData && chartTotal > 0
      const offPeakShareText = chartTotal > 0
        ? `${Math.round(((chartTotal - chartPeakTotal) / chartTotal) * 100)}%`
        : '—'

      const hourlyTokenValues = hasTodayData ? (snapshot.hourlyTokens ?? []) : []
      const hourlyCostValues = hasTodayData && Array.isArray(snapshot.hourlyCosts) ? snapshot.hourlyCosts : []
      let splitPeakTokens = 0
      let splitOffTokens = 0
      let splitPeakCost = 0
      let splitOffCost = 0
      for (let hour = 0; hour < 24; hour += 1) {
        const tokens = Number(hourlyTokenValues[hour]) || 0
        const cost = Number(hourlyCostValues[hour]) || 0
        if (peakFlags[hour]) {
          splitPeakTokens += tokens
          splitPeakCost += cost
        } else {
          splitOffTokens += tokens
          splitOffCost += cost
        }
      }
      const splitTotalTokens = splitPeakTokens + splitOffTokens
      const splitTotalCost = splitPeakCost + splitOffCost
      const splitPeakShare = splitTotalTokens > 0 ? splitPeakTokens / splitTotalTokens : 0
      // Only count the hourly buckets that actually consumed tokens, so the
      // peak/off-peak durations describe usage time rather than wall-clock time.
      let peakDurationMs = 0
      let offDurationMs = 0
      for (let hour = 0; hour < 24; hour += 1) {
        const tokens = Number(hourlyTokenValues[hour]) || 0
        if (tokens <= 0) continue
        if (peakFlags[hour]) peakDurationMs += 3600000
        else offDurationMs += 3600000
      }
      const durationText = (ms) => {
        const hourUnit = t('relHourUnit').trim()
        const minuteUnit = t('relMinuteUnit').trim()
        const totalMinutes = Math.max(0, Math.round(ms / 60000))
        const hours = Math.floor(totalMinutes / 60)
        const minutes = totalMinutes % 60
        if (hours > 0) return minutes === 0 ? `${hours}${hourUnit}` : `${hours}${hourUnit}${minutes}${minuteUnit}`
        return `${minutes}${minuteUnit}`
      }
      const fullCountdown = preciseCountdown(state.remaining, t)
      const compactTime = compactRemainingText(state.remaining, t)
      const periodLabel = peak ? t('peakState') : t('offPeakState')
      const updatedRelative = hasData && snapshot?.updatedAt ? relativeTime(snapshot.updatedAt, now, t) : null
      const statusText = error !== null
        ? `${errorText(error, t)}${snapshot?.updatedAt ? ` · ${t('lastData')} ${timeLabel(snapshot.updatedAt)}` : ''}`
        : hasTodayData ? null : t('loading')
      const cardTitle = [statusText, t('toggleHint'), t('deepSeekScope')].filter(Boolean).join(' · ')
      const mutedColor = stale ? 'var(--dsw-alias-label-secondary)' : 'var(--dsw-alias-label-primary)'
      const priceColor = peak
        ? 'var(--dsw-alias-state-warn-primary)'
        : 'var(--dsw-alias-state-success-primary)'
      const metricLabel = {
        fontWeight: 600,
        letterSpacing: '0.06em',
        color: 'var(--dsw-alias-label-secondary)',
        whiteSpace: 'nowrap',
      }

      const rootStyle = {
        left: position ? position.left : undefined,
        top: position ? position.top : 'calc(var(--dsh-frame-overlay-top, 68px) + 8px)',
        right: position ? undefined : 16,
        width: CARD_WIDTH,
        padding: '10px 12px 10px',
        borderRadius: 'var(--dsw-radius-xl, 18px)',
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 0,
      }

      const warningMark = error !== null
        ? h('span', {
          style: { color: 'var(--dsw-alias-state-warn-primary)', fontSize: '0.86em', fontWeight: 700, flex: 'none' },
          'aria-hidden': true,
        }, '!')
        : null

      const usageButton = h('button', {
        type: 'button',
        className: 'dsh-pulse-whale',
        'data-no-drag': true,
        onClick: openUsagePage,
        title: t('usagePage'),
        'aria-label': t('usagePage'),
      }, h(WhaleIcon, { size: 14 }))

      const refreshButton = h('button', {
        type: 'button',
        className: 'dsh-pulse-refresh',
        'data-no-drag': true,
        'data-spinning': refreshing ? 'true' : 'false',
        disabled: refreshing,
        onClick: refreshNow,
        title: refreshing ? t('refreshing') : t('refresh'),
        'aria-label': refreshing ? t('refreshing') : t('refresh'),
      }, h(RefreshIcon))

      const toggleButton = h('button', {
        type: 'button',
        className: 'dsh-pulse-toggle',
        'data-no-drag': true,
        'aria-expanded': !collapsed,
        'aria-label': t('toggleHint'),
        title: t('toggleHint'),
        onClick: toggleCollapsed,
      }, collapsed ? '▸' : '▾')

      const periodBadge = h('span', {
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          color: priceColor,
          fontSize: '1em',
          fontWeight: 600,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          flex: 'none',
          flexShrink: 0,
        },
        title: `${periodLabel} · ${compactTime}`,
        'aria-label': `${periodLabel} ${compactTime}`,
      },
      peak ? h(ClockIcon) : h(LeafIcon),
      h('span', null, periodLabel),
      h('span', {
        style: {
          marginLeft: 2,
          fontVariantNumeric: 'tabular-nums',
          color: priceColor,
          opacity: 0.85,
          fontWeight: 600,
        },
      }, compactTime))

      const usageRow = h('div', {
        style: {
          display: 'flex',
          alignItems: 'baseline',
          gap: 4,
          flexWrap: 'wrap',
          minWidth: 0,
        },
      },
        warningMark,
        h('span', { style: { ...metricLabel, fontSize: '0.62em' } }, t('expToday')),
        h('span', {
          style: {
            fontSize: '1.2em',
            fontWeight: 650,
            letterSpacing: -0.4,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
            color: stale
              ? 'var(--dsw-alias-label-secondary)'
              : 'var(--dsw-alias-state-success-primary)',
            whiteSpace: 'nowrap',
            userSelect: 'text',
          },
          title: hasTodayData ? `${symbol}${costValue}` : '—',
        }, costText),
        h('span', { style: { flex: 1 } }),
        h('span', {
          style: {
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: 3,
            fontSize: '1.2em',
            whiteSpace: 'nowrap',
            userSelect: 'text',
          },
        },
        h('span', {
          style: {
            fontWeight: 700,
            color: 'var(--dsw-alias-label-primary)',
            fontVariantNumeric: 'tabular-nums',
          },
        }, tokensValue),
        h('span', {
          style: {
            fontSize: '0.58em',
            fontWeight: 500,
            color: 'var(--dsw-alias-label-secondary)',
          },
        }, 'tok')))

      const balanceRow = h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          rowGap: 2,
          flexWrap: 'wrap',
          marginTop: 2,
          fontSize: '0.7em',
          lineHeight: 1.2,
          color: 'var(--dsw-alias-label-secondary)',
          whiteSpace: 'nowrap',
        },
      },
        periodBadge,
        h('span', {
          style: {
            display: 'inline-flex',
            alignItems: 'baseline',
            gap: 4,
            whiteSpace: 'nowrap',
          },
        },
        h('span', { style: metricLabel }, t('availableBalance')),
        h('span', {
          key: balanceBump,
          className: balanceBump > 0 ? 'dsh-pulse-balance-bump' : undefined,
          style: {
            fontSize: balanceSecondaryFontSize,
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            color: mutedColor,
            userSelect: 'text',
          },
          title: hasData ? `${symbol}${balanceValue}` : '—',
        }, balanceText)))

      const coinElement = balanceBump > 0
        ? h('span', {
          key: balanceBump,
          className: 'dsh-pulse-coin',
          'aria-hidden': true,
        }, symbol)
        : null

      const splitRow = (label, color, tokens, cost, durationMs) => h('div', {
        style: {
          display: 'grid',
          gridTemplateColumns: '4px auto 1fr 4.8em 4.6em 1.5em 3.5em',
          columnGap: '0.35em',
          alignItems: 'center',
          fontSize: '0.64em',
          lineHeight: 1.5,
        },
      },
      h('span', {
        style: { width: 4, height: 4, borderRadius: 2, background: color },
      }),
      h('span', { style: { color, fontWeight: 600, whiteSpace: 'nowrap' } }, label),
      h('span'),
      h('span', {
        style: {
          textAlign: 'right',
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--dsw-alias-brand-primary)',
          whiteSpace: 'nowrap',
        },
      }, `${symbol}${formatMoney(cost)}`),
      h('span', {
        style: {
          textAlign: 'right',
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
          color: 'var(--dsw-alias-label-primary)',
        },
      }, formatTokens(tokens)),
      h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, 'tok'),
      h('span', {
        style: {
          textAlign: 'right',
          color: 'var(--dsw-alias-label-secondary)',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        },
      }, durationText(durationMs)))

      const splitBlock = (splitTotalTokens > 0 || splitTotalCost > 0)
        ? h('div', {
          title: t('expSplitHint'),
          style: {
            marginTop: 8,
            padding: '6px 8px',
            borderRadius: 9,
            background: 'color-mix(in srgb, var(--dsw-alias-label-primary) 4%, transparent)',
            border: '0.5px solid var(--dsw-alias-border-l1)',
          },
        },
        splitRow(t('expPeakTime'), 'var(--dsw-alias-state-warn-primary)', splitPeakTokens, splitPeakCost, peakDurationMs),
        splitRow(t('expOffPeakTime'), 'var(--dsw-alias-state-success-primary)', splitOffTokens, splitOffCost, offDurationMs),
        h('div', {
          style: {
            height: 2.5,
            marginTop: 3,
            borderRadius: 2,
            overflow: 'hidden',
            background: 'color-mix(in srgb, var(--dsw-alias-state-success-primary) 30%, transparent)',
          },
        },
        h('div', {
          style: {
            height: '100%',
            width: `${Math.round(splitPeakShare * 100)}%`,
            borderRadius: 2,
            background: 'color-mix(in srgb, var(--dsw-alias-state-warn-primary) 72%, transparent)',
          },
        })))
        : null

      const rootEvents = {
        onPointerDown,
        onPointerMove,
        onPointerUp: finishDrag,
        onPointerCancel: finishDrag,
        onLostPointerCapture: finishDrag,
        onKeyDown,
        onDragStart: (event) => event.preventDefault(),
      }

      if (collapsed) {
        return h('div', {
          ref: rootRef,
          className: 'dsh-pulse-card dsh-pulse-card--collapsed',
          style: rootStyle,
          role: 'region',
          'aria-label': 'Pulse',
          title: cardTitle,
          tabIndex: 0,
          'data-dragging': dragging ? 'true' : 'false',
          ...rootEvents,
        },
        toggleButton,
        usageRow,
        balanceRow,
        coinElement)
      }

      const nextPeak = !peak
      const nextAccent = nextPeak
        ? 'var(--dsw-alias-state-warn-primary)'
        : 'var(--dsw-alias-state-success-primary)'
      return h('div', {
        ref: rootRef,
        className: 'dsh-pulse-card',
        style: rootStyle,
        role: 'region',
        'aria-label': 'Pulse',
        title: cardTitle,
        tabIndex: 0,
        'data-dragging': dragging ? 'true' : 'false',
        ...rootEvents,
      },
      toggleButton,
      usageRow,
      balanceRow,
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          marginTop: 8,
          fontSize: '0.79em',
          fontWeight: 600,
          color: nextAccent,
          whiteSpace: 'nowrap',
        },
      },
      nextPeak ? h(ClockIcon) : h(LeafIcon),
      h('span', null, t(nextPeak ? 'expToPeak' : 'expToOffPeak')),
      h('span', {
        style: {
          marginLeft: 2,
          fontVariantNumeric: 'tabular-nums',
          fontWeight: 650,
          color: 'var(--dsw-alias-label-primary)',
        },
      }, fullCountdown)),
      noDeepSeekUsage
        ? h('div', {
          role: 'status',
          style: {
            marginTop: 6,
            fontSize: '0.66em',
            color: 'var(--dsw-alias-label-secondary)',
            lineHeight: 1.45,
          },
        }, t('noDeepSeekUsage'))
        : null,
      hasChartData
        ? h(TokenTrendChart, {
          series: modelSeries,
          hourlyTokens: snapshot.hourlyTokens ?? [],
          peakFlags,
          now,
          offPeakShare: offPeakShareText,
          highlightPeak: peak,
          t,
        })
        : null,
      splitBlock,
      workspaceUsage !== null ? h(WorkspaceUsage, { usage: workspaceUsage, t }) : null,
      heatmapDays !== null && heatmapDays.length > 0
        ? h(UsageHeatmap, {
          days: heatmapDays,
          t,
          symbol,
          costUnavailable: historyCostUnavailable,
        })
        : null,
      historyIssue !== null
        ? h('div', {
          role: 'status',
          'aria-live': 'polite',
          style: {
            marginTop: 2,
            fontSize: '0.62em',
            color: 'var(--dsw-alias-state-warn-primary)',
            opacity: 0.85,
          },
        }, `${t('expHeatmapTitle')}: ${errorText(historyIssue, t)}`)
        : null,
      h('div', {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 6,
        },
      },
      h('span', {
        style: {
          fontSize: '0.66em',
          color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary))',
          opacity: 0.8,
          whiteSpace: 'nowrap',
        },
      }, updatedRelative !== null ? `${t('expUpdated')} ${updatedRelative}` : t('loading')),
      h('span', {
        style: { display: 'inline-flex', alignItems: 'center', gap: 2 },
      }, refreshButton, usageButton)),
      error !== null
        ? h('div', {
          role: 'status',
          'aria-live': 'polite',
          style: {
            marginTop: 2,
            fontSize: '0.66em',
            color: 'var(--dsw-alias-state-warn-primary)',
            opacity: 0.9,
          },
        }, errorText(error, t))
        : null,
      updateInfo !== null
        ? h('a', {
          className: 'dsh-pulse-update',
          href: updateInfo.url,
          target: '_blank',
          rel: 'noopener noreferrer',
          'data-no-drag': true,
          title: `${t('updateOpen')}: ${updateInfo.current} → ${updateInfo.latest}`,
          'aria-label': `${t('updateAvailable')} v${updateInfo.latest}`,
        },
        h('span', { className: 'dsh-pulse-update-dot', 'aria-hidden': true }),
        h(UpdateIcon),
        h('span', null, `${t('updateAvailable')} v${updateInfo.latest}${updateInfo.installKind === 'local' ? ` · ${t('updateLocalHint')}` : ''}`))
        : null,
      coinElement)
    }

    // ---------------------------------------------------------------- plugin

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = 'dsh-pulse'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => style.remove()
        }, 'dsh-pulse: styles')

        ctx.effect(() => ctx.locale.register(NS, ALL_LOCALES), 'dsh-pulse: dictionaries')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-pulse.compact',
          order: 5,
          locale: NS,
          inject: () => ({ t }),
        }, PulseCard))
      },
    }
  },
})
