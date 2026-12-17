"use client";
import React, { useContext } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import Lookup from "@/data/Lookup";
import { Button } from "../ui/button";
import { useGoogleLogin } from "@react-oauth/google";
import axios from "axios";
import { UserDetailContext } from "@/context/UserDetailContext";
import { useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import uuid4 from "uuid4";
import { toast } from "sonner";

function SignInDialog({ openDialog, closeDialog }) {
  const { userDetail, setUserDetail } = useContext(UserDetailContext);
  const CreateUser = useMutation(api.users.CreateUser);
  const convex = useConvex();

  const googleLogin = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      // Ask our server for its own sign-in cookie. The AI only works with it,
      // so a refusal keeps the dialog open instead of looking signed in.
      const session = await fetch("/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ accessToken: tokenResponse?.access_token }),
      }).catch((error) => {
        console.error("Could not start the session", error);
        return null;
      });
      if (!session?.ok) {
        toast("Sign-in could not be finished. Please try again.");
        return;
      }
      const userInfo = await axios.get(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        { headers: { Authorization: "Bearer " + tokenResponse?.access_token } }
      );

      const user = userInfo.data;
      await CreateUser({
        name: user?.name,
        email: user?.email,
        picture: user?.picture,
        uid: uuid4(),
      });
      if (typeof window !== undefined) {
        localStorage.setItem("user", JSON.stringify(user));
      }
      // Use the saved account, which carries the token balance; Google's
      // profile alone does not.
      const saved = await convex.query(api.users.GetUser, { email: user?.email }).catch(() => null);
      setUserDetail(saved || user);
      closeDialog(false, { signedIn: true });
    },
    onError: (errorResponse) => console.error("Sign-in did not work", errorResponse),
  });
  return (
    <Dialog open={openDialog} onOpenChange={closeDialog}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="sr-only">{Lookup.SIGNIN_HEADING}</DialogTitle>
          {/* <DialogDescription> */}
          <div className="flex flex-col justify-center items-center gap-3">
            <h2 className="text-2xl font-bold text-center bg-gradient-to-r from-blue-500 to-pink-500 text-transparent bg-clip-text">
              {Lookup.SIGNIN_HEADING}
            </h2>
            <p className="text-blue-300 mt-2 text-center text-xl">
              {Lookup.SIGNIN_SUBHEADING}
            </p>
            <Button
              className="bg-gradient-to-r text-white from-blue-500 to-pink-500 p-4   hover:from-blue-600 hover:to-pink-600 transition duration-300 mt-4"
              onClick={() => googleLogin()}
            >
              Sign in with Google
            </Button>
            {/* <p>{Lookup.SIGNIn_AGREEMENT_TEXT}</p> */}
          </div>
          {/* </DialogDescription> */}
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}

export default SignInDialog;
