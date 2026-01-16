export default () => ({
  port: process.env.PORT || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  //   database
  database: {
    url: process.env.DATABASE_URL,
  },

  //   JWT Authentication
  jwt: {
    secret: process.env.JWT_SECRET,
    expiration: process.env.JWT_EXPIRATION || '7d',
  },

  //   Security
  bcrypt: {
    saltRounds: process.env.SALT_ROUNDS || 10,
  },

  //   roster rules
  rosterRules: {
    minShiftHours: 3,
    maxShiftHours: 8,
    absoluteMaxShiftHours: 9,
    minRestBetweenShifts: 11,
    maxDailyHours: 9,
    contractPeriodDays: 14,
  },
});
