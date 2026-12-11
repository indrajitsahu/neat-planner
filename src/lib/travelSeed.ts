import { addDays } from "./date";
import type { DirectMessage, ISODate, TravelFriend, Trip, TripMessage, TripPlan } from "./types";

// Two sample trips with pins, plans and a chat thread, dated relative to today
export function createTravelSeed(today: ISODate): {
  trips: Trip[];
  tripPlans: TripPlan[];
  tripMessages: TripMessage[];
  travelFriends: TravelFriend[];
  directMessages: DirectMessage[];
} {
  const d = (n: number) => addDays(today, n);
  const now = Date.now();
  const crew = [
    { name: "Maya", color: "#f97316" },
    { name: "Leo", color: "#0ea5e9" },
    { name: "Priya", color: "#a855f7" },
    { name: "Sam", color: "#22c55e" },
  ];
  return {
    trips: [
      {
        id: "trip-swiss",
        title: "Traveling to Switzerland",
        destination: "Lucerne, Switzerland",
        start: d(2),
        end: d(7),
        time: "11:00",
        cover: "alps",
        lat: 47.0502,
        lng: 8.3093,
        members: crew,
      },
      {
        id: "trip-kyoto",
        title: "Kyoto in bloom",
        destination: "Kyoto, Japan",
        start: d(18),
        end: d(24),
        time: "09:30",
        cover: "sakura",
        lat: 35.0116,
        lng: 135.7681,
        members: crew.slice(0, 2),
      },
    ],
    tripPlans: [
      { id: "tp1", tripId: "trip-swiss", title: "Old Town walk & Chapel Bridge", date: d(2), time: "15:00", endTime: "17:00", location: "Kapellbrücke, Lucerne", lat: 47.0517, lng: 8.3075, cover: "lake" },
      { id: "tp2", tripId: "trip-swiss", title: "Cogwheel up Mount Pilatus", date: d(3), time: "09:00", endTime: "14:00", location: "Pilatus Kulm", lat: 46.9790, lng: 8.2553, cover: "alps" },
      { id: "tp3", tripId: "trip-swiss", title: "Lake cruise at sunset", date: d(4), time: "18:30", endTime: "20:00", location: "Lake Lucerne", lat: 47.0, lng: 8.4, cover: "sunset" },
      { id: "tp4", tripId: "trip-swiss", title: "Camping by the forest", date: d(5), time: "11:00", location: "Engelberg", lat: 46.8199, lng: 8.4073, cover: "forest", notes: "Pack the tent and warm layers" },
      { id: "tp5", tripId: "trip-swiss", title: "Fondue dinner", date: d(6), time: "19:30", location: "Wirtshaus Galliker", cover: "city" },
      { id: "tp6", tripId: "trip-kyoto", title: "Fushimi Inari at dawn", date: d(19), time: "06:00", endTime: "09:00", location: "Fushimi Inari Taisha", lat: 34.9671, lng: 135.7727, cover: "sakura" },
      { id: "tp7", tripId: "trip-kyoto", title: "Arashiyama bamboo grove", date: d(20), time: "10:00", location: "Arashiyama", lat: 35.0170, lng: 135.6713, cover: "forest" },
    ],
    tripMessages: [
      { id: "tm1", tripId: "trip-swiss", authorId: "Maya", authorName: "Maya", text: "Morning! Tickets for Pilatus are booked", at: now - 3 * 3600_000 },
      { id: "tm2", tripId: "trip-swiss", authorId: "me", authorName: "You", text: "Amazing, thank you!", at: now - 2.8 * 3600_000 },
      {
        id: "tm3",
        tripId: "trip-swiss",
        authorId: "Leo",
        authorName: "Leo",
        proposal: { title: "Sunrise at Rigi", date: d(5), time: "05:30", location: "Rigi Kulm", cover: "sunset", status: "pending" },
        at: now - 2 * 3600_000,
      },
      { id: "tm4", tripId: "trip-swiss", authorId: "Priya", authorName: "Priya", text: "Count me in for the lake cruise", at: now - 40 * 60_000 },
      { id: "tm5", tripId: "trip-kyoto", authorId: "Maya", authorName: "Maya", text: "Cherry blossom forecast looks perfect for those dates", at: now - 26 * 3600_000 },
    ],
    travelFriends: [
      { email: "aarav@example.com", nickname: "Aarav" },
      { email: "meera@example.com", nickname: "Meera" },
    ],
    directMessages: [
      { id: "dm1", friendEmail: "aarav@example.com", fromMe: false, authorName: "Aarav", text: "Saw your Swiss trip plans. Any room for one more?", at: now - 5 * 3600_000 },
      { id: "dm2", friendEmail: "aarav@example.com", fromMe: true, authorName: "You", text: "Always! Sending you an invite", at: now - 4.5 * 3600_000 },
      {
        id: "dm3",
        friendEmail: "meera@example.com",
        fromMe: false,
        authorName: "Meera",
        proposal: { title: "Toy train to Darjeeling", date: d(4), time: "08:00", location: "Darjeeling Himalayan Railway", cover: "forest", status: "pending" },
        at: now - 50 * 60_000,
      },
    ],
  };
}
