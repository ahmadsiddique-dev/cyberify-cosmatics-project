export function getMockAccountData(fullName: string) {
  return {
    orders: [
      {
        number: "CF-20481",
        date: "November 18, 2026",
        status: "Delivered",
        total: 68.5,
        items: ["Hydrating face serum", "Daily SPF 30"],
      },
      {
        number: "CF-19832",
        date: "October 29, 2026",
        status: "In transit",
        total: 42,
        items: ["Gentle cleansing balm"],
      },
    ],
    addresses: [
      {
        label: "Home",
        recipient: fullName,
        lines: ["128 Willow Lane", "Brooklyn, NY 11201"],
        phone: "(555) 010-2048",
        isDefault: true,
      },
      {
        label: "Work",
        recipient: fullName,
        lines: ["44 Mercer Street, Suite 5", "New York, NY 10013"],
        phone: "(555) 010-2048",
        isDefault: false,
      },
    ],
    searches: [
      { query: "fragrance-free moisturizer", date: "November 22, 2026", matches: 12 },
      { query: "vitamin C serum", date: "November 19, 2026", matches: 8 },
      { query: "mineral sunscreen", date: "November 12, 2026", matches: 6 },
    ],
    reviews: [
      {
        product: "Daily SPF 30",
        date: "November 20, 2026",
        rating: 5,
        comment: "Lightweight, comfortable, and easy to wear every day.",
      },
      {
        product: "Gentle cleansing balm",
        date: "November 2, 2026",
        rating: 4,
        comment: "Takes off makeup well and leaves my skin feeling soft.",
      },
    ],
  };
}
