
const {
  Client,
  GatewayIntentBits,
  Events
} = require("discord.js");

const { createClient } = require("@supabase/supabase-js");
const http = require("http");

const ALLOWED_ORIGIN = "https://naf702jjjihg-sudo.github.io";
const MAX_BODY_SIZE = 12000;

if (
  !process.env.SUPABASE_URL ||
  !process.env.SUPABASE_SERVICE_ROLE_KEY ||
  !process.env.DISCORD_TOKEN
) {
  throw new Error("تأكد من متغيرات البيئة في Railway.");
}

// اتصال Supabase من الخادم فقط
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers
  ]
});

let botReady = false;
let messagesCount = 0;

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, data) {
  res.writeHead(status);
  res.end(JSON.stringify(data));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    let tooLarge = false;

    req.on("data", chunk => {
      size += chunk.length;

      if (size > MAX_BODY_SIZE) {
        tooLarge = true;
        return;
      }

      body += chunk.toString("utf8");
    });

    req.on("end", () => {
      if (tooLarge) {
        return reject(new ApiError(413, "حجم البيانات كبير."));
      }

      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new ApiError(400, "صيغة البيانات غير صحيحة."));
      }
    });

    req.on("error", reject);
  });
}

async function discordRequest(path, token) {
  const response = await fetch(
    `https://discord.com/api/v10${path}`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError(401, "انتهت صلاحية ربط Discord. سجّل الدخول مجدداً.");
    }

    throw new ApiError(403, "تعذر التحقق من حساب Discord.");
  }

  return response.json();
}

// تشغيل البوت
client.once(Events.ClientReady, () => {
  botReady = true;
  console.log(`TEOKI BOT online: ${client.user.tag}`);
});

client.on("error", error => {
  console.error("Discord error:", error.message);
});

// حساب الرسائل
client.on("messageCreate", message => {
  if (!message.author.bot) {
    messagesCount++;
  }
});

// الترحيب التلقائي
client.on("guildMemberAdd", async member => {
  try {
    const { data, error } = await supabase
      .from("teoki_welcome")
      .select("channel_id, welcome_message, enabled")
      .eq("guild_id", member.guild.id)
      .maybeSingle();

    if (error) throw error;
    if (!data || !data.enabled) return;

    const channel = await member.guild.channels.fetch(
      data.channel_id
    );

    if (
      !channel ||
      !channel.isTextBased() ||
      typeof channel.send !== "function"
    ) {
      return;
    }

    const welcomeText = data.welcome_message
      .replaceAll("{user}", `<@${member.id}>`)
      .replaceAll("{server}", member.guild.name);

    await channel.send({
      content: welcomeText,
      allowedMentions: {
        parse: [],
        users: [member.id],
        roles: []
      }
    });

    console.log(`Welcome sent in ${member.guild.name}`);
  } catch (error) {
    console.error("Welcome error:", error.message);
  }
});

// API
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;

  res.setHeader("Vary", "Origin");
  res.setHeader("Content-Type", "application/json");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Discord-Provider-Token"
  );

  if (origin && origin !== ALLOWED_ORIGIN) {
    return sendJson(res, 403, {
      error: "هذا المصدر غير مسموح له."
    });
  }

  if (origin === ALLOWED_ORIGIN) {
    res.setHeader("Access-Control-Allow-Origin", ALLOWED_ORIGIN);
  }

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const pathname = new URL(
    req.url,
    "http://localhost"
  ).pathname;

  try {
    // حالة البوت
    if (req.method === "GET" && pathname === "/api/status") {
      const guilds = botReady
        ? Array.from(client.guilds.cache.values())
        : [];

      const membersCount = guilds.reduce(
        (total, guild) => total + guild.memberCount,
        0
      );

      return sendJson(res, 200, {
        name: "TEOKI BOT",
        online: botReady,
        servers: guilds.length,
        members: membersCount,
        messages: messagesCount
      });
    }

    // حفظ إعدادات الترحيب
    if (req.method === "POST" && pathname === "/api/welcome") {
      if (!botReady) {
        throw new ApiError(503, "البوت غير متصل حالياً.");
      }

      const authorization = req.headers.authorization || "";
      const supabaseToken = authorization.startsWith("Bearer ")
        ? authorization.slice(7)
        : "";

      const discordToken =
        req.headers["x-discord-provider-token"];

      if (!supabaseToken || typeof discordToken !== "string") {
        throw new ApiError(
          401,
          "سجّل الدخول إلى حسابك واربط Discord."
        );
      }

      const body = await readJson(req);

      const channelId = String(body.channel_id || "").trim();
      const welcomeMessage = String(
        body.welcome_message || ""
      ).trim();

      const enabled = body.enabled === undefined
        ? true
        : body.enabled;

      if (!/^\d{17,20}$/.test(channelId)) {
        throw new ApiError(400, "معرّف القناة غير صحيح.");
      }

      if (!welcomeMessage || welcomeMessage.length > 1800) {
        throw new ApiError(
          400,
          "اكتب رسالة ترحيب لا تتجاوز 1800 حرف."
        );
      }

      if (typeof enabled !== "boolean") {
        throw new ApiError(400, "قيمة التفعيل غير صحيحة.");
      }

      // التحقق من جلسة Supabase
      const {
        data: { user },
        error: authError
      } = await supabase.auth.getUser(supabaseToken);

      if (authError || !user) {
        throw new ApiError(401, "جلسة تسجيل الدخول غير صالحة.");
      }

      // التحقق من أن Discord هو الحساب المرتبط نفسه
      const discordUser = await discordRequest(
        "/users/@me",
        discordToken
      );

      const discordIdentity = (user.identities || []).find(
        identity => identity.provider === "discord"
      );

      const linkedDiscordId =
        discordIdentity?.provider_id ||
        discordIdentity?.id ||
        discordIdentity?.identity_data?.sub;

      if (
        !linkedDiscordId ||
        String(linkedDiscordId) !== String(discordUser.id)
      ) {
        throw new ApiError(
          403,
          "حساب Discord لا يطابق الحساب المرتبط."
        );
      }

      // التحقق من صلاحية المستخدم في السيرفر
      const userGuilds = await discordRequest(
        "/users/@me/guilds",
        discordToken
      );

      const channel = await client.channels.fetch(channelId);

      if (!channel || !channel.guildId) {
        throw new ApiError(
          404,
          "القناة غير موجودة أو ليست قناة سيرفر."
        );
      }

      const guildId = channel.guildId;

      const selectedGuild = userGuilds.find(
        guild => guild.id === guildId
      );

      if (!selectedGuild) {
        throw new ApiError(
          403,
          "لا تملك صلاحية الوصول لهذا السيرفر."
        );
      }

      const permissions = BigInt(
        selectedGuild.permissions || "0"
      );

      const canManageGuild =
        (permissions & 0x20n) !== 0n ||
        (permissions & 0x8n) !== 0n;

      if (!canManageGuild) {
        throw new ApiError(
          403,
          "تحتاج صلاحية إدارة السيرفر في Discord."
        );
      }

      if (
        !channel.isTextBased() ||
        typeof channel.send !== "function"
      ) {
        throw new ApiError(
          400,
          "اختر قناة نصية صالحة."
        );
      }

      // التأكد من وجود البوت في السيرفر وصلاحياته
      const guild = await client.guilds.fetch(guildId);

      const botMember = await guild.members.fetchMe();

      const botPermissions = channel.permissionsFor(botMember);

      if (
        !botPermissions ||
        !botPermissions.has(["ViewChannel", "SendMessages"])
      ) {
        throw new ApiError(
          403,
          "البوت يحتاج صلاحية عرض القناة وإرسال الرسائل."
        );
      }

      // الحفظ في Supabase
      const { error: saveError } = await supabase
        .from("teoki_welcome")
        .upsert(
          {
            guild_id: guildId,
            channel_id: channelId,
            welcome_message: welcomeMessage,
            enabled,
            updated_at: new Date().toISOString()
          },
          {
            onConflict: "guild_id"
          }
        );

      if (saveError) {
        console.error("Supabase save error:", saveError.message);
        throw new ApiError(500, "تعذر حفظ الإعدادات.");
      }

      return sendJson(res, 200, {
        success: true,
        message: "تم حفظ إعدادات الترحيب بنجاح.",
        guild_id: guildId,
        channel_id: channelId
      });
    }

    return sendJson(res, 404, {
      error: "المسار غير موجود."
    });

  } catch (error) {
    const status = error instanceof ApiError
      ? error.status
      : 500;

    if (!(error instanceof ApiError)) {
      console.error("API error:", error.message);
    }

    return sendJson(res, status, {
      error: error instanceof ApiError
        ? error.message
        : "حدث خطأ داخلي في الخدمة."
    });
  }
});

const PORT = process.env.PORT || 8080;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`TEOKI API running on port ${PORT}`);
});

client.login(process.env.DISCORD_TOKEN).catch(error => {
  console.error("Discord login failed:", error.message);
});
