//! Cuts the recogniser's growing text into captions: whole sentences where it can, readable pieces where it cannot.

/// One line for the screen. `done` lines no longer change.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct Caption {
    pub text: String,
    pub done: bool,
}

const LONGEST: usize = 140; // characters; two overlay lines
const SHORTEST_CUT: usize = 40;
/// A full stop after one of these does not end a sentence. Single letters (z. B., d. h.) never do.
const SHORT_FORMS: [&str; 14] = ["bzw", "ca", "usw", "etc", "vgl", "ggf", "evtl", "Dr", "Prof", "Nr", "Hr", "Fr", "St", "Mio"];

/// Remembers how much of the text has already been handed out as finished captions.
#[derive(Default)]
pub struct Splitter {
    used: usize,
}

impl Splitter {
    /// `text` is everything recognised since speech began. With `last` the speech is over.
    pub fn feed(&mut self, text: &str, last: bool) -> Vec<Caption> {
        let mut out = Vec::new();
        loop {
            let rest = text.get(self.used..).unwrap_or("");
            let Some(cut) = sentence_end(rest).or_else(|| long_cut(rest)) else { break };
            push(&mut out, &rest[..cut], true);
            self.used += cut;
        }
        push(&mut out, text.get(self.used..).unwrap_or(""), last);
        if last {
            self.used = 0;
        }
        out
    }
}

fn push(out: &mut Vec<Caption>, text: &str, done: bool) {
    let text = text.trim();
    if !text.is_empty() {
        out.push(Caption { text: text.to_string(), done });
    }
}

/// Byte length of the first finished sentence: it ends once the next one has visibly begun.
fn sentence_end(s: &str) -> Option<usize> {
    for (i, c) in s.char_indices() {
        if !matches!(c, '.' | '!' | '?' | '…') {
            continue;
        }
        let end = i + c.len_utf8();
        let after = &s[end..];
        let next = after.trim_start();
        if next.len() == after.len() || !next.starts_with(|n: char| n.is_uppercase() || n == '„' || n == '"') {
            continue;
        }
        if c == '.' {
            let word = s[..i].rsplit(|w: char| !w.is_alphanumeric()).next().unwrap_or("");
            let date = !word.is_empty() && word.chars().all(|d| d.is_ascii_digit()) && word.len() <= 2;
            if word.chars().count() == 1 || date || SHORT_FORMS.contains(&word) {
                continue;
            }
        }
        if s[..end].chars().count() <= LONGEST {
            return Some(end);
        }
    }
    None
}

/// Nobody paused and no full stop came: cut after a comma, or at least between words.
fn long_cut(s: &str) -> Option<usize> {
    let s_trim = s.trim_start();
    let (limit, _) = s_trim.char_indices().nth(LONGEST)?;
    let head = &s_trim[..limit];
    let early = head.char_indices().nth(SHORTEST_CUT).map_or(0, |(i, _)| i);
    let cut = head.rfind(',').filter(|&i| i > early).map(|i| i + 1).or_else(|| head.rfind(' ')).unwrap_or(limit);
    Some(s.len() - s_trim.len() + cut)
}
