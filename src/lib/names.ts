// Reddit-style random user names: Adjective + Noun + number, e.g. "BrightOtter482"
const ADJ = ['Bright', 'Swift', 'Quiet', 'Lucky', 'Brave', 'Calm', 'Clever', 'Cosmic', 'Curious', 'Gentle', 'Happy', 'Jolly', 'Kind', 'Mellow', 'Nimble', 'Plucky', 'Rapid', 'Sunny', 'Witty', 'Zesty', 'Bold', 'Misty', 'Golden', 'Silver'];
const NOUN = ['Otter', 'Falcon', 'Panda', 'Comet', 'Maple', 'Fox', 'Heron', 'Lynx', 'Pebble', 'Raven', 'Tiger', 'Willow', 'Badger', 'Cedar', 'Dolphin', 'Ember', 'Gecko', 'Koala', 'Lotus', 'Meteor', 'Owl', 'Pixel', 'Quokka', 'River'];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
export const randomName = () => `${pick(ADJ)}${pick(NOUN)}${Math.floor(Math.random() * 900 + 100)}`;
