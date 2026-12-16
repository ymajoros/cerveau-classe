use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::SaltString};
use axum::{
    Json, Router,
    extract::{Path, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    middleware,
    response::Response,
    routing::{get, post},
};
use serde_json::{Value as V, json};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use std::{
    collections::HashMap,
    fs::{self, File, OpenOptions},
    io,
    os::unix::fs::OpenOptionsExt,
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tower_http::services::ServeDir;
use uuid::Uuid;
type Store = Arc<RoomStore>;

struct RoomStore {
    rooms: Mutex<HashMap<String, Room>>,
    directory: Option<PathBuf>,
}

impl RoomStore {
    fn open(directory: Option<PathBuf>) -> io::Result<Self> {
        let mut rooms = HashMap::new();
        if let Some(directory) = &directory {
            fs::create_dir_all(directory)?;
            for entry in fs::read_dir(directory)? {
                let path = entry?.path();
                if path.extension().and_then(|ext| ext.to_str()) != Some("json") {
                    continue;
                }
                let code = path
                    .file_stem()
                    .and_then(|stem| stem.to_str())
                    .filter(|code| {
                        code.len() == 6 && code.bytes().all(|byte| byte.is_ascii_digit())
                    })
                    .ok_or_else(|| io::Error::other("invalid classroom file name"))?;
                let mut room: Room = serde_json::from_reader(File::open(&path)?)?;
                room.stamp = file_stamp(&path);
                for participant in room.participants.values_mut() {
                    if !participant["assignment"].is_string() {
                        participant["assignment"] = json!(id());
                    }
                }
                rooms.insert(code.to_owned(), room);
            }
        }
        Ok(Self {
            rooms: Mutex::new(rooms),
            directory,
        })
    }

    /// During a rolling update two servers share the volume: take the other one's
    /// changes before reading or changing a class.
    fn sync(&self, rooms: &mut HashMap<String, Room>, code: &str) {
        let Some(directory) = &self.directory else {
            return;
        };
        if code.len() != 6 || !code.bytes().all(|byte| byte.is_ascii_digit()) {
            return;
        }
        let path = directory.join(format!("{code}.json"));
        let Some(stamp) = file_stamp(&path) else {
            return;
        };
        if rooms
            .get(code)
            .is_some_and(|room| room.stamp == Some(stamp))
        {
            return;
        }
        let loaded = File::open(&path)
            .and_then(|file| serde_json::from_reader::<_, Room>(file).map_err(io::Error::from));
        match loaded {
            Ok(mut room) => {
                room.stamp = Some(stamp);
                if let Some(current) = rooms.get(code) {
                    room.attempts = current.attempts.clone();
                }
                rooms.insert(code.to_owned(), room);
            }
            Err(error) => eprintln!("Could not reload classroom {code}: {error}"),
        }
    }

    fn save(&self, code: &str, room: &mut Room) -> Result<(), StatusCode> {
        let Some(directory) = &self.directory else {
            return Ok(());
        };
        let pending = directory.join(format!(".{code}.tmp"));
        let target = directory.join(format!("{code}.json"));
        let result = (|| -> io::Result<()> {
            let mut file = OpenOptions::new()
                .write(true)
                .create(true)
                .truncate(true)
                .mode(0o600)
                .open(&pending)?;
            serde_json::to_writer(&mut file, room)?;
            file.sync_all()?;
            fs::rename(&pending, &target)?;
            room.stamp = file_stamp(&target);
            if let Err(error) = File::open(directory).and_then(|dir| dir.sync_all()) {
                eprintln!("Could not sync classroom directory: {error}");
            }
            Ok(())
        })();
        result.map_err(|error| {
            eprintln!("Could not save classroom: {error}");
            StatusCode::INTERNAL_SERVER_ERROR
        })
    }
}
type ResultJson = Result<Json<V>, StatusCode>;
const BAD: StatusCode = StatusCode::BAD_REQUEST;
const FORBIDDEN: StatusCode = StatusCode::FORBIDDEN;
const NOT_FOUND: StatusCode = StatusCode::NOT_FOUND;
#[derive(Clone, serde::Serialize, serde::Deserialize)]
struct Room {
    phase: i64,
    // The persistent recovery key identifies the room, never a dashboard session.
    token: String,
    #[serde(default)]
    password_hash: Option<String>,
    // Facilitator sessions are saved as hashes with their expiry (Unix seconds),
    // so a new server version keeps the facilitators signed in without the
    // file holding a usable session.
    #[serde(default)]
    sessions: HashMap<String, u64>,
    // Identity of the file this copy was read from or written to. Each save
    // renames a new file into place, so the inode changes even when two saves
    // fall in the same clock tick.
    #[serde(skip)]
    stamp: Option<FileStamp>,
    #[serde(skip)]
    attempts: Vec<Instant>,
    groups: HashMap<i64, V>,
    neurons: HashMap<i64, V>,
    participants: HashMap<String, V>,
    samples: Vec<V>,
    // Optional class name chosen by the facilitator, e.g. "P5A GBX".
    #[serde(default)]
    name: Option<String>,
    // When the class was created (Unix seconds): the date of the workshop.
    #[serde(default)]
    created: Option<u64>,
}
type FileStamp = (u64, u64, Option<SystemTime>);
fn file_stamp(path: &std::path::Path) -> Option<FileStamp> {
    use std::os::unix::fs::MetadataExt;
    let meta = fs::metadata(path).ok()?;
    Some((meta.ino(), meta.size(), meta.modified().ok()))
}
fn session_hash(session: &str) -> String {
    use blake2::{Blake2s256, Digest};
    Blake2s256::digest(session.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
fn unix_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_secs())
}
fn id() -> String {
    Uuid::new_v4().to_string()
}
fn num(v: &V, k: &str, min: i64, max: i64) -> Result<i64, StatusCode> {
    v[k].as_i64()
        .filter(|n| (*n >= min) && (*n <= max))
        .ok_or(BAD)
}
fn vector(v: &V, k: &str, min: i64, max: i64) -> Result<Vec<i64>, StatusCode> {
    let a = v[k].as_array().filter(|a| a.len() == 64).ok_or(BAD)?;
    a.iter()
        .map(|x| x.as_i64().filter(|n| *n >= min && *n <= max).ok_or(BAD))
        .collect()
}
fn forward(w: &[i64], x: &[i64], b: i64) -> i64 {
    b + w.iter().zip(x).map(|(a, b)| a * b).sum::<i64>()
}
fn correction(g: i64, d: i64, s: i64) -> i64 {
    (d == g) as i64 - (s > 0) as i64
}
const FIX_PASSES: usize = 60;

/// Drawings saved by the groups in step 5, usable by the whole class in step 6.
fn class_drawings(r: &Room) -> Vec<(i64, Vec<i64>)> {
    r.samples
        .iter()
        .filter(|s| {
            s["id"].is_string()
                && s["test"] != true
                && !s["repeat_of"].is_string()
                && s["collective"] != true
                && s["deleted"] != true
        })
        .filter_map(|s| Some((s["digit"].as_i64()?, vector(s, "pixels", 0, 1).ok()?)))
        .collect()
}
fn replay(r: &mut Room, g: i64) {
    let mut w = vec![0; 64];
    let mut b = 0;
    let mut count = 0;
    for e in &r.samples {
        if e["group"].as_i64() != Some(g) || e["test"] == true || e["id"].is_null() {
            continue;
        }
        // A class-wide fix stores the summed change of one neuron, not a drawing.
        if let Some(adjust) = e.get("adjust") {
            let (Ok(delta), Some(bias)) = (
                vector(adjust, "weights", -100000, 100000),
                adjust["bias"].as_i64(),
            ) else {
                continue;
            };
            for (a, d) in w.iter_mut().zip(delta) {
                *a += d;
            }
            b += bias;
            count += 1;
            continue;
        }
        let x = vector(e, "pixels", 0, 1).unwrap();
        // A class correction keeps the change the teacher applied, even if earlier samples change later.
        let d = match e["correction"].as_i64() {
            Some(change) if e["collective"] == true => change,
            _ => correction(g, e["digit"].as_i64().unwrap(), forward(&w, &x, b)),
        };
        for (a, x) in w.iter_mut().zip(x) {
            *a += d * x;
        }
        b += d;
        count += 1;
    }
    if count == 0 {
        r.neurons.remove(&g);
    } else {
        r.neurons
            .insert(g, json!({"group":g,"weights":w,"bias":b,"count":count}));
    }
}
fn digit_training_complete(r: &Room, group: i64) -> bool {
    let Some(neuron) = r.neurons.get(&group) else {
        return false;
    };
    let (Ok(weights), Some(bias)) = (
        vector(neuron, "weights", -100000, 100000),
        neuron["bias"].as_i64(),
    ) else {
        return false;
    };
    let mut digits = [false; 10];
    let mut positive = None;
    let mut two_positives = false;
    for sample in &r.samples {
        if sample["group"].as_i64() != Some(group)
            || sample["test"] == true
            || !sample["id"].is_string()
            || sample["repeat_of"].is_string()
            || sample["collective"] == true
        {
            continue;
        }
        let (Ok(digit), Ok(pixels)) = (num(sample, "digit", 0, 9), vector(sample, "pixels", 0, 1))
        else {
            return false;
        };
        if (forward(&weights, &pixels, bias) > 0) != (digit == group) {
            return false;
        }
        digits[digit as usize] = true;
        if digit == group {
            if let Some(first) = &positive {
                two_positives |= first != &pixels;
            } else {
                positive = Some(pixels);
            }
        }
    }
    two_positives && digits.into_iter().all(|seen| seen)
}

fn recheck_digit_progress(r: &mut Room, group: i64) {
    if r.groups
        .get(&group)
        .is_some_and(|progress| progress["done"]["5"] == true)
        && !digit_training_complete(r, group)
    {
        r.groups.get_mut(&group).unwrap()["done"]["5"] = json!(false);
    }
}
impl Room {
    fn issue_session(&mut self) -> String {
        let now = unix_now();
        self.sessions.retain(|_, expiry| *expiry > now);
        let session = id();
        self.sessions.insert(session_hash(&session), now + 8 * 3600);
        session
    }
    fn teacher(&self, credential: &str) -> bool {
        self.sessions
            .get(&session_hash(credential))
            .is_some_and(|expiry| *expiry > unix_now())
    }
}

// Limit concurrent memory use without holding the classroom lock during hashing.
static PASSWORD_WORK: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(2);
async fn check_password(data: &V, existing: Option<String>) -> Result<String, StatusCode> {
    let password = data["password"]
        .as_str()
        .filter(|p| (8..=128).contains(&p.chars().count()))
        .ok_or(BAD)?
        .to_owned();
    let permit = PASSWORD_WORK
        .try_acquire()
        .map_err(|_| StatusCode::TOO_MANY_REQUESTS)?;
    tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let argon = Argon2::default();
        if let Some(hash) = existing {
            let parsed = PasswordHash::new(&hash).map_err(|_| FORBIDDEN)?;
            argon
                .verify_password(password.as_bytes(), &parsed)
                .map_err(|_| FORBIDDEN)?;
            Ok(hash)
        } else {
            let salt = SaltString::encode_b64(Uuid::new_v4().as_bytes()).map_err(|_| BAD)?;
            argon
                .hash_password(password.as_bytes(), &salt)
                .map(|h| h.to_string())
                .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)
        }
    })
    .await
    .map_err(|_| StatusCode::INTERNAL_SERVER_ERROR)?
}
async fn unlock(
    State(s): State<Store>,
    Path(code): Path<String>,
    Json(data): Json<V>,
) -> ResultJson {
    let existing = {
        let mut rooms = s.rooms.lock().unwrap();
        s.sync(&mut rooms, &code);
        let r = rooms.get_mut(&code).ok_or(NOT_FOUND)?;
        if data["token"].as_str() != Some(&r.token) {
            return Err(FORBIDDEN);
        }
        if data["check_setup"] == true {
            return Ok(Json(json!({"setup":r.password_hash.is_none()})));
        }
        if r.password_hash.is_none() && data["setup"] != true {
            return Err(StatusCode::PRECONDITION_REQUIRED);
        }
        r.attempts.retain(|t| t.elapsed() < Duration::from_secs(60));
        if r.attempts.len() >= 5 {
            return Err(StatusCode::TOO_MANY_REQUESTS);
        }
        r.attempts.push(Instant::now());
        r.password_hash.clone()
    };
    let hash = check_password(&data, existing.clone()).await?;
    let mut rooms = s.rooms.lock().unwrap();
    s.sync(&mut rooms, &code);
    let room = rooms.get_mut(&code).ok_or(NOT_FOUND)?;
    if room.password_hash != existing {
        return Err(FORBIDDEN);
    }
    let mut updated = room.clone();
    if existing.is_none() {
        updated.password_hash = Some(hash);
    }
    let session = updated.issue_session();
    s.save(&code, &mut updated)?;
    updated.attempts.clear();
    *room = updated;
    Ok(Json(json!({"session":session})))
}
async fn lock(State(s): State<Store>, Path(code): Path<String>, headers: HeaderMap) -> StatusCode {
    let mut rooms = s.rooms.lock().unwrap();
    s.sync(&mut rooms, &code);
    if let Some(room) = rooms.get_mut(&code)
        && room
            .sessions
            .remove(&session_hash(bearer(&headers).unwrap_or_default()))
            .is_some()
    {
        let mut updated = room.clone();
        if s.save(&code, &mut updated).is_ok() {
            *room = updated;
        }
    }
    StatusCode::NO_CONTENT
}
async fn create(State(s): State<Store>, Json(data): Json<V>) -> ResultJson {
    let password_hash = Some(check_password(&data, None).await?);
    let mut rooms = s.rooms.lock().unwrap();
    let code = loop {
        let c = format!("{:06}", rand::random_range(0..1_000_000));
        s.sync(&mut rooms, &c);
        if !rooms.contains_key(&c) {
            break c;
        }
    };
    let token = id();
    let mut room = Room {
        password_hash,
        sessions: HashMap::new(),
        stamp: None,
        attempts: vec![],
        phase: 1,
        token: token.clone(),
        groups: HashMap::new(),
        neurons: HashMap::new(),
        participants: HashMap::new(),
        samples: vec![],
        name: None,
        created: Some(unix_now()),
    };
    let session = room.issue_session();
    s.save(&code, &mut room)?;
    rooms.insert(code.clone(), room);
    Ok(Json(json!({"code":code,"token":token,"session":session})))
}
async fn state(State(s): State<Store>, Path(c): Path<String>, headers: HeaderMap) -> ResultJson {
    let mut rooms = s.rooms.lock().unwrap();
    s.sync(&mut rooms, &c);
    let r = rooms.get(&c).ok_or(NOT_FOUND)?;
    let authorized = bearer(&headers)
        .is_some_and(|credential| r.teacher(credential) || r.participants.contains_key(credential));
    if !authorized {
        return Err(FORBIDDEN);
    }
    let samples: Vec<V> = r
        .samples
        .iter()
        .map(|e| {
            let mut e = e.clone();
            e.as_object_mut().unwrap().remove("owner");
            e
        })
        .collect();
    Ok(Json(
        json!({"name":r.name,"phase":r.phase,"groups":r.groups,"neurons":r.neurons,"samples":samples,"participants":r.participants.values().collect::<Vec<_>>()}),
    ))
}
/// Read-only view of the class robot: the ten neurons and the gallery drawings.
/// Public on purpose: the pupils open it with the class code alone.
async fn robot(State(s): State<Store>, Path(code): Path<String>) -> ResultJson {
    let mut rooms = s.rooms.lock().unwrap();
    s.sync(&mut rooms, &code);
    let r = rooms.get(&code).ok_or(NOT_FOUND)?;
    let mut neurons: Vec<V> = r
        .neurons
        .values()
        .map(|n| json!({"group": n["group"], "weights": n["weights"], "bias": n["bias"]}))
        .collect();
    neurons.sort_by_key(|n| n["group"].as_i64());
    let gallery: Vec<V> = class_drawings(r)
        .into_iter()
        .map(|(digit, pixels)| json!({"digit": digit, "pixels": pixels}))
        .collect();
    Ok(Json(json!({"name": r.name, "created": r.created, "neurons": neurons, "gallery": gallery})))
}
fn bearer(headers: &HeaderMap) -> Option<&str> {
    headers
        .get(header::AUTHORIZATION)?
        .to_str()
        .ok()?
        .strip_prefix("Bearer ")
}

async fn dashboard(
    State(s): State<Store>,
    Path(code): Path<String>,
    headers: HeaderMap,
) -> StatusCode {
    let mut rooms = s.rooms.lock().unwrap();
    s.sync(&mut rooms, &code);
    let Some(room) = rooms.get(&code) else {
        return NOT_FOUND;
    };
    if bearer(&headers).is_some_and(|key| room.teacher(key)) {
        StatusCode::NO_CONTENT
    } else {
        FORBIDDEN
    }
}

async fn update(
    State(s): State<Store>,
    Path((c, a)): Path<(String, String)>,
    Json(d): Json<V>,
) -> ResultJson {
    let mut rooms = s.rooms.lock().unwrap();
    s.sync(&mut rooms, &c);
    let mut room = rooms.get(&c).ok_or(NOT_FOUND)?.clone();
    let response = apply_update(&mut room, &a, d)?;
    s.save(&c, &mut room)?;
    rooms.insert(c, room);
    Ok(response)
}

/// Team names: one funny adjective and one animal, both drawn at random.
/// Animals: French, French is feminine, Dutch, English, Romanian, Romanian is feminine.
const TEAM_ANIMALS: [(&str, bool, &str, &str, &str, bool); 24] = [
    (
        "Pingouins",
        false,
        "Pinguïns",
        "Penguins",
        "Pinguinii",
        false,
    ),
    ("Lamas", false, "Lama's", "Llamas", "Lamele", true),
    ("Hérissons", false, "Egels", "Hedgehogs", "Aricii", false),
    ("Paresseux", false, "Luiaards", "Sloths", "Leneșii", false),
    ("Poules", true, "Kippen", "Chickens", "Găinile", true),
    ("Loutres", true, "Otters", "Otters", "Vidrele", true),
    ("Canards", false, "Eenden", "Ducks", "Rațele", true),
    (
        "Hamsters",
        false,
        "Hamsters",
        "Hamsters",
        "Hamsterii",
        false,
    ),
    ("Grenouilles", true, "Kikkers", "Frogs", "Broaștele", true),
    ("Chèvres", true, "Geiten", "Goats", "Caprele", true),
    ("Hiboux", false, "Uilen", "Owls", "Bufnițele", true),
    ("Escargots", false, "Slakken", "Snails", "Melcii", false),
    ("Castors", false, "Bevers", "Beavers", "Castorii", false),
    (
        "Écureuils",
        false,
        "Eekhoorns",
        "Squirrels",
        "Veverițele",
        true,
    ),
    ("Morses", false, "Walrussen", "Walruses", "Morsele", true),
    (
        "Autruches",
        true,
        "Struisvogels",
        "Ostriches",
        "Struții",
        false,
    ),
    ("Chameaux", false, "Kamelen", "Camels", "Cămilele", true),
    ("Dindons", false, "Kalkoenen", "Turkeys", "Curcanii", false),
    ("Vaches", true, "Koeien", "Cows", "Vacile", true),
    (
        "Kangourous",
        false,
        "Kangoeroes",
        "Kangaroos",
        "Cangurii",
        false,
    ),
    (
        "Pieuvres",
        true,
        "Octopussen",
        "Octopuses",
        "Caracatițele",
        true,
    ),
    ("Blaireaux", false, "Dassen", "Badgers", "Bursucii", false),
    ("Moutons", false, "Schapen", "Sheep", "Oile", true),
    (
        "Tortues",
        true,
        "Schildpadden",
        "Turtles",
        "Țestoasele",
        true,
    ),
];
/// Adjectives: French masculine, French feminine, Dutch, English, Romanian masculine, Romanian feminine.
const TEAM_ADJECTIVES: [(&str, &str, &str, &str, &str, &str); 20] = [
    (
        "chatouilleux",
        "chatouilleuses",
        "Kietelige",
        "Ticklish",
        "Gâdilicioși",
        "Gâdilicioase",
    ),
    (
        "grincheux",
        "grincheuses",
        "Mopperende",
        "Grumpy",
        "Morocănoși",
        "Morocănoase",
    ),
    (
        "farceurs",
        "farceuses",
        "Ondeugende",
        "Cheeky",
        "Poznași",
        "Poznașe",
    ),
    (
        "gourmands",
        "gourmandes",
        "Snoepende",
        "Greedy",
        "Pofticioși",
        "Pofticioase",
    ),
    (
        "étourdis",
        "étourdies",
        "Verstrooide",
        "Scatterbrained",
        "Zăpăciți",
        "Zăpăcite",
    ),
    (
        "dansants",
        "dansantes",
        "Dansende",
        "Dancing",
        "Dansatori",
        "Dansatoare",
    ),
    (
        "ébouriffés",
        "ébouriffées",
        "Warrige",
        "Scruffy",
        "Ciufuliți",
        "Ciufulite",
    ),
    (
        "bavards",
        "bavardes",
        "Kwebbelende",
        "Chatty",
        "Vorbăreți",
        "Vorbărețe",
    ),
    (
        "endormis",
        "endormies",
        "Slaperige",
        "Sleepy",
        "Somnoroși",
        "Somnoroase",
    ),
    (
        "maladroits",
        "maladroites",
        "Onhandige",
        "Clumsy",
        "Stângaci",
        "Stângace",
    ),
    (
        "rigolos",
        "rigolotes",
        "Grappige",
        "Funny",
        "Hazlii",
        "Hazlii",
    ),
    (
        "frileux",
        "frileuses",
        "Koukleumende",
        "Chilly",
        "Friguroși",
        "Friguroase",
    ),
    (
        "chanteurs",
        "chanteuses",
        "Zingende",
        "Singing",
        "Cântăreți",
        "Cântărețe",
    ),
    (
        "têtus",
        "têtues",
        "Koppige",
        "Stubborn",
        "Încăpățânați",
        "Încăpățânate",
    ),
    (
        "affamés",
        "affamées",
        "Uitgehongerde",
        "Starving",
        "Flămânzi",
        "Flămânde",
    ),
    (
        "courageux",
        "courageuses",
        "Dappere",
        "Brave",
        "Curajoși",
        "Curajoase",
    ),
    (
        "farfelus",
        "farfelues",
        "Gekke",
        "Wacky",
        "Trăsniți",
        "Trăsnite",
    ),
    ("timides", "timides", "Verlegen", "Shy", "Timizi", "Timide"),
    (
        "musclés",
        "musclées",
        "Gespierde",
        "Muscly",
        "Musculoși",
        "Musculoase",
    ),
    (
        "pressés",
        "pressées",
        "Haastige",
        "Hasty",
        "Grăbiți",
        "Grăbite",
    ),
];

fn team_name(lang: Option<&str>, animal: usize, adjective: usize) -> String {
    let (fr, fr_fem, nl, en, ro, ro_fem) = TEAM_ANIMALS[animal];
    let (fr_m, fr_f, nl_adj, en_adj, ro_m, ro_f) = TEAM_ADJECTIVES[adjective];
    match lang {
        Some("nl") => format!("De {nl_adj} {nl}"),
        Some("en") => format!("The {en_adj} {en}"),
        Some("ro") => format!("{ro} {}", if ro_fem { ro_f } else { ro_m }),
        _ => format!("Les {fr} {}", if fr_fem { fr_f } else { fr_m }),
    }
}

/// Draws a name whose animal no other team in the room has yet, when one is left.
fn random_team_name(room: &Room, participant: &str, lang: Option<&str>) -> String {
    let used = |animal: usize| {
        let (fr, _, nl, en, ro, _) = TEAM_ANIMALS[animal];
        let word = Some(match lang {
            Some("nl") => nl,
            Some("en") => en,
            Some("ro") => ro,
            _ => fr,
        });
        room.participants.iter().any(|(id, entry)| {
            id != participant
                && entry["name"]
                    .as_str()
                    .zip(word)
                    .is_some_and(|(name, word)| name.split_whitespace().any(|part| part == word))
        })
    };
    let free: Vec<usize> = (0..TEAM_ANIMALS.len()).filter(|&a| !used(a)).collect();
    let animal = if free.is_empty() {
        rand::random_range(0..TEAM_ANIMALS.len())
    } else {
        free[rand::random_range(0..free.len())]
    };
    team_name(lang, animal, rand::random_range(0..TEAM_ADJECTIVES.len()))
}

fn join_group(room: &mut Room, participant: Option<&str>, lang: Option<&str>) -> ResultJson {
    let participant = match participant {
        Some(value) => Uuid::parse_str(value)
            .ok()
            .filter(|id| id.get_version() == Some(uuid::Version::Random))
            .ok_or(BAD)?
            .to_string(),
        None => id(),
    };
    if participant == room.token || room.teacher(&participant) {
        return Err(BAD);
    }
    if let Some(existing) = room.participants.get(&participant) {
        return Ok(Json(json!({
            "id": participant, "group": existing["group"], "name": existing["name"],
            "confirmed": existing["confirmed"].as_bool().unwrap_or(true)
        })));
    }

    let group = (0..10)
        .find(|&group| {
            !room
                .participants
                .values()
                .any(|entry| entry["group"] == group)
        })
        .ok_or(StatusCode::CONFLICT)?;
    let base_name = random_team_name(room, &participant, lang);
    let mut name = base_name.to_owned();
    let mut suffix = 2;
    while group_name_taken(room, &name, &participant) {
        name = format!("{base_name} {suffix}");
        suffix += 1;
    }
    room.participants.insert(
        participant.clone(),
        json!({"name": name, "group": group, "phase": room.phase, "assignment": id(), "confirmed": false}),
    );
    Ok(Json(
        json!({"id": participant, "group": group, "name": name, "confirmed": false}),
    ))
}

fn group_name_taken(room: &Room, name: &str, participant: &str) -> bool {
    let candidate = name.to_lowercase();
    room.participants.iter().any(|(id, entry)| {
        id != participant
            && entry["name"]
                .as_str()
                .is_some_and(|existing| existing.to_lowercase() == candidate)
    })
}

fn rename_group(room: &mut Room, d: &V, teacher: bool) -> ResultJson {
    let name = d["name"].as_str().ok_or(BAD)?.trim();
    if name.is_empty() || name.chars().count() > 40 || name.chars().any(char::is_control) {
        return Err(BAD);
    }
    if teacher && !d["group"].is_null() {
        let group = num(d, "group", 0, 9)?;
        let members: Vec<String> = room
            .participants
            .iter()
            .filter(|(_, entry)| entry["group"].as_i64() == Some(group))
            .map(|(id, _)| id.clone())
            .collect();
        if members.is_empty() {
            return Err(NOT_FOUND);
        }
        let candidate = name.to_lowercase();
        if room.participants.iter().any(|(id, entry)| {
            !members.contains(id)
                && entry["name"]
                    .as_str()
                    .is_some_and(|existing| existing.to_lowercase() == candidate)
        }) {
            return Err(StatusCode::CONFLICT);
        }
        for id in members {
            room.participants.get_mut(&id).unwrap()["name"] = json!(name);
        }
        return Ok(Json(json!({"name": name})));
    }
    let participant = d["participant"].as_str().ok_or(FORBIDDEN)?;
    if !room.participants.contains_key(participant) {
        return Err(FORBIDDEN);
    }
    if group_name_taken(room, name, participant) {
        return Err(StatusCode::CONFLICT);
    }
    let entry = room.participants.get_mut(participant).unwrap();
    entry["name"] = json!(name);
    entry["confirmed"] = json!(true);
    Ok(Json(json!({"name": name})))
}

fn apply_update(r: &mut Room, a: &str, mut d: V) -> ResultJson {
    if a == "join" {
        return join_group(r, d["participant"].as_str(), d["lang"].as_str());
    }
    let teacher = d["token"].as_str().is_some_and(|key| r.teacher(key));
    if a == "rename-group" {
        return rename_group(r, &d, teacher);
    }
    if a == "rename-class" {
        if !teacher {
            return Err(FORBIDDEN);
        }
        let name = d["name"].as_str().ok_or(BAD)?.trim();
        if name.chars().count() > 40 || name.chars().any(char::is_control) {
            return Err(BAD);
        }
        r.name = (!name.is_empty()).then(|| name.to_string());
        return Ok(Json(json!({ "name": r.name })));
    }

    if a == "remove-group" {
        if !teacher {
            return Err(FORBIDDEN);
        }
        let group = num(&d, "group", 0, 9)?;
        let assignment = d["assignment"].as_str().ok_or(BAD)?;
        if !r.participants.values().any(|entry| {
            entry["group"].as_i64() == Some(group)
                && entry["assignment"].as_str() == Some(assignment)
        }) {
            return Err(StatusCode::CONFLICT);
        }
        r.participants
            .retain(|_, entry| entry["group"].as_i64() != Some(group));
        r.groups.remove(&group);
        r.neurons.remove(&group);
        r.samples
            .retain(|entry| entry["group"].as_i64() != Some(group));
        return Ok(Json(json!({"ok": true})));
    }
    if a == "phase" {
        if !teacher {
            return Err(FORBIDDEN);
        }
        r.phase = num(&d, "phase", 1, 6)?;
        return Ok(Json(json!({"ok":true})));
    }
    if a == "collective-fix" {
        if !teacher || r.phase != 6 {
            return Err(FORBIDDEN);
        }
        let groups = if d["all"] == true {
            (0..10).collect::<Vec<_>>()
        } else {
            vec![num(&d, "group", 0, 9)?]
        };
        let pool = class_drawings(r);
        if pool.is_empty() {
            return Err(BAD);
        }
        let mut changed = 0;
        let mut remaining = 0;
        let mut adjustments = Vec::new();
        for group in groups {
            let (mut w, mut b) = match r.neurons.get(&group) {
                Some(neuron) => (
                    vector(neuron, "weights", -100000, 100000)?,
                    neuron["bias"].as_i64().ok_or(BAD)?,
                ),
                None => (vec![0; 64], 0),
            };
            let (start_w, start_b) = (w.clone(), b);
            for _ in 0..FIX_PASSES {
                let mut clean = true;
                for (digit, x) in &pool {
                    let change = correction(group, *digit, forward(&w, x, b));
                    if change != 0 {
                        clean = false;
                        changed += 1;
                        for (a, x) in w.iter_mut().zip(x) {
                            *a += change * x;
                        }
                        b += change;
                    }
                }
                if clean {
                    break;
                }
            }
            remaining += pool
                .iter()
                .filter(|(digit, x)| correction(group, *digit, forward(&w, x, b)) != 0)
                .count();
            if w != start_w || b != start_b {
                let delta: Vec<i64> = w.iter().zip(&start_w).map(|(a, s)| a - s).collect();
                adjustments.push((group, delta, b - start_b));
            }
        }
        if r.samples.len() + adjustments.len() > 10000 {
            return Err(BAD);
        }
        for (group, weights, bias) in adjustments {
            r.samples.push(
                json!({"id":id(),"group":group,"test":false,"collective":true,
                "adjust":{"weights":weights,"bias":bias}}),
            );
            replay(r, group);
            recheck_digit_progress(r, group);
        }
        return Ok(Json(
            json!({"ok":true,"changed":changed,"remaining":remaining}),
        ));
    }
    // Drawings added during the class review (the facilitator's own or handwritten
    // examples) join the gallery and the automatic correction. They belong to no
    // group (group -1), so no neuron is replayed from them.
    // A student may send one drawing at a time from step 6, up to 30 each.
    if a == "collective-add" {
        let student = if teacher {
            None
        } else {
            let key = d["participant"].as_str().ok_or(FORBIDDEN)?;
            let participant = r.participants.get(key).ok_or(FORBIDDEN)?;
            let group = participant["group"].as_i64().ok_or(FORBIDDEN)?;
            let sent = r
                .samples
                .iter()
                .filter(|sample| sample["review"] == true && sample["owner"] == key)
                .count();
            if sent >= 30 {
                return Err(StatusCode::TOO_MANY_REQUESTS);
            }
            Some((key.to_owned(), group, participant["name"].clone()))
        };
        if r.phase != 6 {
            return Err(FORBIDDEN);
        }
        let most = if student.is_some() { 1 } else { 100 };
        let drawings = d["drawings"]
            .as_array()
            .filter(|a| !a.is_empty() && a.len() <= most)
            .ok_or(BAD)?;
        let mut added = Vec::new();
        for drawing in drawings {
            let digit = num(drawing, "digit", 0, 9)?;
            let pixels = vector(drawing, "pixels", 0, 1)?;
            if !pixels.contains(&1) {
                return Err(BAD);
            }
            let mut sample = json!({"id":id(),"group":-1,"digit":digit,"pixels":pixels,"test":false,"review":true});
            if let Some((key, group, name)) = &student {
                sample["owner"] = json!(key);
                sample["from_group"] = json!(group);
                sample["author"] = name.clone();
            }
            added.push(sample);
        }
        if r.samples.len() + added.len() > 10000 {
            return Err(BAD);
        }
        let ids: Vec<V> = added.iter().map(|sample| sample["id"].clone()).collect();
        r.samples.extend(added);
        return Ok(Json(json!({"ids":ids})));
    }
    if a == "collective-train" {
        if !teacher || r.phase != 6 {
            return Err(FORBIDDEN);
        }
        let digit = num(&d, "digit", 0, 9)?;
        let pixels = vector(&d, "pixels", 0, 1)?;
        if !pixels.contains(&1) {
            return Err(BAD);
        }
        let all = d["all"] == true;
        let groups = if all {
            (0..10).collect::<Vec<_>>()
        } else {
            vec![num(&d, "group", 0, 9)?]
        };
        let mut changes = Vec::new();
        for group in groups {
            let score = if let Some(neuron) = r.neurons.get(&group) {
                let weights = vector(neuron, "weights", -100000, 100000)?;
                let bias = neuron["bias"].as_i64().ok_or(BAD)?;
                forward(&weights, &pixels, bias)
            } else {
                0
            };
            let change = correction(group, digit, score);
            if !all && num(&d, "correction", -1, 1)? != change {
                return Err(StatusCode::CONFLICT);
            }
            if change != 0 {
                changes.push((group, change));
            }
        }
        if r.samples.len() + changes.len() > 10000 {
            return Err(BAD);
        }
        for (group, change) in &changes {
            r.samples.push(
                json!({"id":id(),"group":group,"digit":digit,"pixels":pixels,
                "test":false,"collective":true,"correction":change}),
            );
            replay(r, *group);
            recheck_digit_progress(r, *group);
        }
        return Ok(Json(json!({"ok":true,"changed":changes.len()})));
    }
    let p = d["participant"]
        .as_str()
        .and_then(|i| r.participants.get(i));
    if a == "edit-example" {
        let i = r
            .samples
            .iter()
            .position(|e| {
                e["id"].is_string()
                    && e["id"] == d["id"]
                    && !e["repeat_of"].is_string()
                    && e["collective"] != true
                    && e["deleted"] != true
            })
            .ok_or(NOT_FOUND)?;
        let g = r.samples[i]["group"].as_i64().ok_or(BAD)?;
        if (g < 0 && !teacher) || (!teacher && p.and_then(|p| p["group"].as_i64()) != Some(g)) {
            return Err(FORBIDDEN);
        }
        let id = r.samples[i]["id"].clone();
        if d["delete"] == true && g < 0 {
            // A deleted review drawing stays as a marker, so the same handwritten
            // example is never offered again.
            r.samples[i]["deleted"] = json!(true);
        } else if d["delete"] == true {
            r.samples
                .retain(|sample| sample["id"] != id && sample["repeat_of"] != id);
        } else {
            let digit = num(&d, "digit", 0, 9)?;
            for sample in &mut r.samples {
                if sample["id"] == id || sample["repeat_of"] == id {
                    sample["digit"] = json!(digit);
                }
            }
        }
        if g >= 0 {
            replay(r, g);
            recheck_digit_progress(r, g);
        }
        return Ok(Json(json!({"ok":true})));
    }
    let p = p.ok_or(FORBIDDEN)?;
    let g = p["group"].as_i64().ok_or(BAD)?;
    if a == "train" {
        let repeat_of = d["repeat_of"].as_str();
        let example = if let Some(id) = repeat_of {
            r.samples
                .iter()
                .find(|sample| {
                    sample["id"] == id
                        && sample["group"].as_i64() == Some(g)
                        && sample["test"] == false
                        && !sample["repeat_of"].is_string()
                        && sample["collective"] != true
                })
                .ok_or(NOT_FOUND)?
        } else {
            &d
        };
        let x = vector(example, "pixels", 0, 1)?;
        if !x.contains(&1) || r.samples.len() >= 10000 {
            return Err(BAD);
        }
        let digit = num(example, "digit", 0, 9)?;
        let score = if let Some(n) = r.neurons.get(&g) {
            forward(
                &vector(n, "weights", -100000, 100000)?,
                &x,
                n["bias"].as_i64().ok_or(BAD)?,
            )
        } else {
            0
        };
        if num(&d, "correction", -1, 1)? != correction(g, digit, score) {
            return Err(StatusCode::CONFLICT);
        }
        let mut sample =
            json!({"id":id(),"group":g,"digit":digit,"pixels":x,"author":p["name"],"test":false});
        if let Some(original) = repeat_of {
            sample["repeat_of"] = json!(original);
        }
        r.samples.push(sample);
        replay(r, g);
        recheck_digit_progress(r, g);
    } else {
        if num(&d, "group", 0, 9)? != g {
            return Err(FORBIDDEN);
        }
        let participant = d["participant"].as_str().unwrap().to_owned();
        let obj = d.as_object_mut().ok_or(BAD)?;
        for k in ["participant", "token", "name"] {
            obj.remove(k);
        }
        match a {
            "progress" => {
                let phase = num(&d, "phase", 1, 6)?;
                r.participants.get_mut(&participant).unwrap()["phase"] = json!(phase);
                r.groups.insert(g, d);
                recheck_digit_progress(r, g);
            }
            _ => return Err(NOT_FOUND),
        }
    }
    Ok(Json(json!({"ok":true})))
}
async fn revalidate_html(mut response: Response) -> Response {
    if response
        .headers()
        .get(header::CONTENT_TYPE)
        .is_some_and(|content_type| content_type.as_bytes().starts_with(b"text/html"))
    {
        response
            .headers_mut()
            .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-cache"));
    }
    response
}

#[tokio::main]
async fn main() {
    let directory = std::env::var_os("CLASSROOM_DATA_DIR").map(PathBuf::from);
    let store = Arc::new(RoomStore::open(directory).expect("Could not load classroom data"));
    let app = Router::new()
        .route("/api/classes", post(create))
        .route("/api/classes/{code}/state", get(state))
        .route("/api/classes/{code}/dashboard", get(dashboard).post(unlock))
        .route("/api/classes/{code}/lock", post(lock))
        .route("/api/robot/{code}", get(robot))
        .route("/api/classes/{code}/{action}", post(update))
        .fallback_service(ServeDir::new("public"))
        .layer(middleware::map_response(revalidate_html))
        .with_state(store);
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".into());
    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}"))
        .await
        .unwrap();
    // On SIGTERM (a new version is ready), finish the requests in flight first.
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let mut term =
                tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
                    .expect("Could not listen for SIGTERM");
            tokio::select! {
                _ = term.recv() => {}
                _ = tokio::signal::ctrl_c() => {}
            }
        })
        .await
        .unwrap();
}
#[cfg(test)]
mod tests {
    use super::*;
    // Password hashing allows one request at a time, and tests run in parallel.
    static SERIAL: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
    async fn create_room(store: &Store) -> Json<V> {
        loop {
            match create(State(store.clone()), Json(json!({"password":id()}))).await {
                Err(StatusCode::TOO_MANY_REQUESTS) => {
                    tokio::time::sleep(std::time::Duration::from_millis(50)).await
                }
                result => return result.unwrap(),
            }
        }
    }
    // Every team gets a random funny name, and only the facilitator renames another team.
    #[tokio::test]
    async fn random_team_names_and_teacher_rename() {
        let _serial = SERIAL.lock().await;
        let store = Arc::new(RoomStore::open(None).unwrap());
        let Json(created) = create_room(&store).await;
        let code = created["code"].as_str().unwrap().to_string();
        let mut names = Vec::new();
        for lang in ["fr", "nl", "en", "ro", "fr", "fr", "en", "nl", "ro", "fr"] {
            let Json(joined) = update(
                State(store.clone()),
                Path((code.clone(), "join".into())),
                Json(json!({"lang":lang})),
            )
            .await
            .unwrap();
            let name = joined["name"].as_str().unwrap().to_string();
            println!("{lang}: {name}");
            assert!(!names.contains(&name));
            names.push(name);
        }
        let rename = |data: V| {
            update(
                State(store.clone()),
                Path((code.clone(), "rename-group".into())),
                Json(data),
            )
        };
        let session = created["session"].clone();
        let Json(renamed) = rename(json!({"token":session,"group":0,"name":"Les Super Neurones"}))
            .await
            .unwrap();
        assert_eq!(renamed["name"], "Les Super Neurones");
        assert_eq!(
            rename(json!({"token":session,"group":1,"name":"les super neurones"}))
                .await
                .err(),
            Some(StatusCode::CONFLICT)
        );
        assert_eq!(
            rename(json!({"group":1,"name":"Hack"})).await.err(),
            Some(FORBIDDEN)
        );
        let rooms = store.rooms.lock().unwrap();
        let room = &rooms[&code];
        assert!(
            room.participants
                .values()
                .any(|p| p["group"] == 0 && p["name"] == "Les Super Neurones")
        );
    }
    // During a rolling update the old and new servers share the volume.
        #[tokio::test]
    async fn robot_is_read_only_and_public() {
        let _serial = SERIAL.lock().await;
        let store = Arc::new(RoomStore::open(None).unwrap());
        let Json(created) = create_room(&store).await;
        let code = created["code"].as_str().unwrap().to_string();
        {
            let mut rooms = store.rooms.lock().unwrap();
            let room = rooms.get_mut(&code).unwrap();
            room.neurons.insert(3, json!({"group":3,"weights":vec![1;64],"bias":-2,"count":1}));
            room.samples.push(json!({"id":"a","group":3,"digit":3,"pixels":vec![1;64],"test":false}));
            room.samples.push(json!({"id":"b","group":3,"digit":3,"pixels":vec![0;64],"test":true}));
        }
        let Json(view) = robot(State(store.clone()), Path(code.clone())).await.unwrap();
        assert_eq!(view["neurons"][0]["bias"], -2);
        assert!(view["neurons"][0].get("count").is_none());
        assert_eq!(view["gallery"].as_array().unwrap().len(), 1);
        assert!(view["gallery"][0].get("owner").is_none());
        assert_eq!(robot(State(store.clone()), Path("000000".into())).await.err(), Some(NOT_FOUND));
        let name = |token: V| {
            update(
                State(store.clone()),
                Path((code.clone(), "rename-class".into())),
                Json(json!({"token": token, "name": " P5A GBX "})),
            )
        };
        assert_eq!(name(V::Null).await.err(), Some(FORBIDDEN));
        name(created["session"].clone()).await.unwrap();
        let Json(view) = robot(State(store), Path(code)).await.unwrap();
        assert_eq!(view["name"], "P5A GBX");
        assert!(view["created"].as_u64().is_some_and(|created| created > 1_700_000_000));
    }
    #[tokio::test]
    async fn two_servers_share_the_volume() {
        let _serial = SERIAL.lock().await;
        let directory = std::env::temp_dir().join(format!("cerveau-test-{}", id()));
        let old = Arc::new(RoomStore::open(Some(directory.clone())).unwrap());
        let Json(created) = create_room(&old).await;
        let code = created["code"].as_str().unwrap().to_string();
        let mut headers = HeaderMap::new();
        headers.insert(
            header::AUTHORIZATION,
            format!("Bearer {}", created["session"].as_str().unwrap())
                .parse()
                .unwrap(),
        );
        let new = Arc::new(RoomStore::open(Some(directory.clone())).unwrap());
        // The facilitator stays signed in on the new server.
        assert_eq!(
            dashboard(State(new.clone()), Path(code.clone()), headers.clone()).await,
            StatusCode::NO_CONTENT
        );
        // A change made on the new server is seen by the old one, and back.
        let session = created["session"].clone();
        update(
            State(new.clone()),
            Path((code.clone(), "phase".into())),
            Json(json!({"token":session,"phase":3})),
        )
        .await
        .unwrap();
        let Json(seen) = state(State(old.clone()), Path(code.clone()), headers.clone())
            .await
            .unwrap();
        assert_eq!(seen["phase"], 3);
        update(
            State(old.clone()),
            Path((code.clone(), "phase".into())),
            Json(json!({"token":session,"phase":4})),
        )
        .await
        .unwrap();
        let Json(seen) = state(State(new.clone()), Path(code.clone()), headers)
            .await
            .unwrap();
        assert_eq!(seen["phase"], 4);
        fs::remove_dir_all(directory).unwrap();
    }
    #[tokio::test]
    async fn teacher_access() {
        let _serial = SERIAL.lock().await;
        let store = Arc::new(RoomStore::open(None).unwrap());
        let state = State(store.clone());
        assert_eq!(
            create(state.clone(), Json(json!({}))).await.unwrap_err(),
            BAD
        );
        let pass = id();
        let Json(created) = create(state.clone(), Json(json!({"password":pass})))
            .await
            .unwrap();
        let code = created["code"].as_str().unwrap().to_string();
        let key = &created["token"];
        let session = &created["session"];
        {
            let rooms = store.rooms.lock().unwrap();
            let room = &rooms[&code];
            assert!(room.teacher(session.as_str().unwrap()));
            let saved = serde_json::to_string(room).unwrap();
            assert!(!saved.contains(&pass) && !saved.contains(session.as_str().unwrap()));
            let mut reopened: Room = serde_json::from_str(&saved).unwrap();
            // A restarted server keeps the facilitator signed in.
            assert!(reopened.teacher(session.as_str().unwrap()));
            assert_eq!(
                apply_update(&mut reopened, "phase", json!({"token":key,"phase":3})).unwrap_err(),
                FORBIDDEN
            );
        }
        let login = |pwd: &str| {
            unlock(
                state.clone(),
                Path(code.clone()),
                Json(json!({"token":key,"password":pwd})),
            )
        };
        assert_eq!(login(&id()).await.unwrap_err(), FORBIDDEN);
        let Json(access) = login(&pass).await.unwrap();
        let mut headers = HeaderMap::new();
        headers.insert(
            header::AUTHORIZATION,
            format!("Bearer {}", access["session"].as_str().unwrap())
                .parse()
                .unwrap(),
        );
        assert_eq!(
            dashboard(state.clone(), Path(code.clone()), headers.clone()).await,
            StatusCode::NO_CONTENT
        );
        lock(state.clone(), Path(code.clone()), headers.clone()).await;
        assert_eq!(
            dashboard(state.clone(), Path(code.clone()), headers).await,
            FORBIDDEN
        );
        store
            .rooms
            .lock()
            .unwrap()
            .get_mut(&code)
            .unwrap()
            .password_hash = None;
        assert_eq!(
            login(&pass).await.unwrap_err(),
            StatusCode::PRECONDITION_REQUIRED
        );
        let _ = unlock(
            state,
            Path(code),
            Json(json!({"token":key,"password":pass,"setup":true})),
        )
        .await
        .unwrap();
    }

    #[test]
    fn rule() {
        assert_eq!(correction(7, 7, 0), 1);
        assert_eq!(correction(7, 2, 1), -1);
        assert_eq!(correction(7, 7, 1), 0);
        assert_eq!(forward(&[2, -1], &[1, 1], 3), 4);
    }
}
