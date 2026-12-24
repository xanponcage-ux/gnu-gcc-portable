import passport from "passport";
//import bcrypt from 'bcrypt';
import LocalStrategy from "passport-local";
import BearerStrategy from "passport-http-bearer";
import { User } from "./../typed/typed";
import UserModel from "../models/usersModel";
import Error from "../models/errors";
import tokens from "./token";

const verifyUser = (user: User) => {
  if (!user) {
    throw new Error.NotAuthorized();
  }
};

async function verifyPassword(password: string, passwordHash: string) {
  // const validPassword = await bcrypt.compare(password, passwordHash);
  // if (!validPassword) {
  //   throw new Error.NotAuthorized();
  // }
}

passport.use(
  new LocalStrategy.Strategy(
    {
      usernameField: "email",
      passwordField: "password",
      session: false,
    },
    async (email, password, done) => {
      try {
        const user = await UserModel.prototype.searchForEmail(email);
        verifyUser(user);
        await verifyPassword(password, user.passwordHash);
        done(null, user);
      } catch (error) {
        done(error);
      }
    }
  )
);

passport.use(
  new BearerStrategy.Strategy(async (token: any, done) => {
    try {
      const claims = tokens.access.verify(token);
      if (!claims.sessionId || typeof claims.payload !== "string") return done(null, false);
      const info = { token, sessionId: claims.sessionId, scope: [] as string[] };
      return done(null, claims.payload, info);
    } catch (error) {
      return done(error);
    }
  })
);

export default passport;
