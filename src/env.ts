import {z} from "zod/v4";

const schema = z.object({
    AMQP_URL: z.url(),
    AMQP_QUEUE: z.string(),
    AMQP_DEAD_QUEUE: z.string(),
    REDIS_URL: z.url(),
    EMAIL_HOST: z.string(),
    EMAIL_PORT: z.enum(["25", "465", "587"]).transform(Number),
    EMAIL_USERNAME: z.string(),
    EMAIL_PASSWORD: z.string(),
    NODE_ENV: z.enum(["development", "production", "test"]).default("production"),
});

const env = schema.parse(process.env);

export default env;
