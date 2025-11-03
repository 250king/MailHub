import env from "./env.js";
import logger from "./logger.js";
import amqp from "amqplib";
import {createTransport} from "nodemailer";
import {createClient} from "redis";

let closing = false;
let server: amqp.ChannelModel | null = null;
let channel: amqp.Channel | null = null;
const options : any = {
    host: env.EMAIL_HOST,
    port: env.EMAIL_PORT,
    auth: {
        user: env.EMAIL_USERNAME,
        pass: env.EMAIL_PASSWORD,
    },
}
switch (env.EMAIL_PORT) {
    case 25:
        options.secure = false;
        options.ignoreTLS = true;
        break;
    case 465:
        options.secure = true;
        break;
    case 587:
        options.secure = false;
        options.requireTLS = true;
        break;
}
const client = createTransport(options)
const redis = createClient({
    url: env.REDIS_URL,
});

const shutdown = async () => {
    if (closing) {
        return;
    }
    logger.info("Shutting down gracefully...");
    closing = true;
    await channel?.close();
    await server?.close();
    process.exit(0);
}
const main = async () => {
    await redis.connect();
    logger.info("Connected to Redis.");
    server = await amqp.connect(env.AMQP_URL);
    channel = await server.createChannel();
    logger.info("Connected to AMQP server.");
    await channel.consume(env.AMQP_QUEUE, async (message) => {
        if (!message) {
            return;
        }
        const content = JSON.parse(message.content.toString());
        logger.info(`Received message from '${content.from}' to ${content.to}`);
        try {
            await client.sendMail({
                from: content.from,
                to: content.to,
                subject: content.subject,
                html: content.body,
            });
            logger.info(`Email sent to ${content.to}`);
            await redis.set(content.to, Math.floor(Date.now() / 1000), {
                EX: 60 * 5, // 5 minutes
            })
            channel!.ack(message);
        } catch (err) {
            logger.error(`Failed to send email to ${content.to}:`, err);
            const death = message.properties.headers?.["x-death"]?.[0]?.count || 0;
            if (death >= 3) {
                logger.error(`Message to ${content.to} has been retried ${death} times. Discarding.`);
                channel!.publish("amq.direct", env.AMQP_DEAD_QUEUE, message.content)
                channel!.ack(message);
                return;
            }
            channel!.reject(message, false);
        }
    });
};

logger.info(`Starting EventHub in environment: ${env.NODE_ENV}...`);
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
main().catch((err) => {
    logger.error("Error in main:", err);
    process.exit(1);
})
