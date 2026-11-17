// Site-wide settings. Change these and redeploy.
// When the admin dashboard is built, these move into the database so you can change them from your phone.

export const site = {
  tagline: "Quiet Souls. Loud Visions.",

  /** Password page, like Shopify's. true = visitors see the "opening soon" page instead of the shop. */
  locked: false,
  /**
   * SHA-256 of the password that lets people past the password page (lowercase hex).
   * Make one in PowerShell:  node -e "console.log(require('crypto').createHash('sha256').update('yourpassword').digest('hex'))"
   * On a static site this only hides the shop from casual visitors. The real lock comes with the backend.
   */
  passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8", // "password"
  lockedHeadline: "The next chapter is loading.",
  lockedText: "The shop is closed while the next series comes together. Leave your email and you'll hear first.",
  /** Drop countdown: an ISO time like "2026-11-20T19:00:00Z" shows a countdown on the password page and opens the shop at that moment. null = no countdown. */
  dropAt: null as string | null,

  instagram: "https://www.instagram.com/",
  email: "",

  /** Shipping & returns page. CHECK THESE: they're placeholders until you set your real prices and times. */
  policies: [
    {
      title: "Shipping",
      body: [
        "Orders are packed and sent from the UK within 2–4 working days.",
        "UK delivery usually takes 2–3 working days after dispatch. You'll get an email with tracking when your order ships.",
        "International shipping is available to selected countries. Times and costs are shown at checkout.",
      ],
    },
    {
      title: "Returns",
      body: [
        "You can return unworn items with tags attached within 14 days of delivery for a refund.",
        "Email us with your order number to start a return. Return postage is paid by the customer unless the item is faulty.",
        "Refunds go back to your original payment method within 5 working days of the return arriving.",
      ],
    },
    {
      title: "Something wrong?",
      body: ["If your order arrives damaged or isn't what you ordered, get in touch within 7 days and we'll put it right."],
    },
  ],
};
