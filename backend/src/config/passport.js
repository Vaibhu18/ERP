import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import ENV from "./env.js";
import User from "../models/user.model.js";

const callbackURL =
  ENV.NODE_ENV === "production" && ENV.API_URL
    ? `${ENV.API_URL.replace(/\/$/, "")}/api/v1/auth/google/callback`
    : "/api/v1/auth/google/callback";

passport.use(
  new GoogleStrategy(
    {
      clientID: ENV.GOOGLE_CLIENT_ID,
      clientSecret: ENV.GOOGLE_CLIENT_SECRET,
      callbackURL,
      proxy: true,
    },
    async function (accessToken, refreshToken, profile, done) {
      try {
        const email = profile.emails?.[0]?.value;
        const googleId = profile.id;
        const displayName =
          profile.displayName ||
          `${profile.name?.givenName || ""} ${profile.name?.familyName || ""}`.trim() ||
          "Google User";
        const profilePicture = profile.photos?.[0]?.value || "";

        if (!email) {
          return done(new Error("No email found in Google profile"), null);
        }

        let user = await User.findOne({
          $or: [{ googleId }, { email }],
        });

        if (user) {
          let isUpdated = false;

          if (!user.googleId) {
            user.googleId = googleId;
            user.provider = "GOOGLE";
            isUpdated = true;
          }

          if (!user.profilePicture && profilePicture) {
            user.profilePicture = profilePicture;
            isUpdated = true;
          }

          if (isUpdated) {
            await user.save();
          }

          return done(null, user);
        }

        user = await User.create({
          name: displayName,
          email,
          googleId,
          provider: "GOOGLE",
          profilePicture,
          role: "EMPLOYEE",
        });

        return done(null, user);
      } catch (error) {
        console.error("Google Strategy Error:", error);
        return done(error, null);
      }
    }
  )
);

export default passport;