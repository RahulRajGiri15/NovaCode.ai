// Questions people ask, answered plainly. Shown on the home page and in Help.
// `limits` is the real daily allowance, so the numbers can never drift.
export function questions(limits) {
  return [
    {
      q: "Is it really free?",
      a: `Yes. There is no card and no trial. Each person gets ${limits.chat} chat messages and ${limits.build} app builds a day, and the count starts again every day at midnight UTC.`,
    },
    {
      q: "Which AI models answer?",
      a: "Free ones, such as Google's Gemini. The picker under the message box lists the models you can use right now. Leave it on Auto and COID AI chooses; if one model is busy or out of free requests, the next one answers instead.",
    },
    {
      q: "Who can see my chats and projects?",
      a: "They are saved under the email you sign in with, and only you can open them. To get an answer, your message is sent to the model service that writes it, and free services may use what they receive to improve their products. Do not paste passwords or private details. The Privacy page has the whole list.",
    },
    {
      q: "What can Code mode build?",
      a: "Small web apps that run in your browser: a to-do list, a calculator, a landing page, a simple game. You describe it, the agent writes the files and you see it running beside the conversation. You can read every file and open a link to share it.",
    },
    {
      q: "What happens when I reach the daily limit?",
      a: "You see a note saying when the allowance is full again. Everything you made stays where it is, and you can keep reading your chats and opening your projects.",
    },
  ];
}
