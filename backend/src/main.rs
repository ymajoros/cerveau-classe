use axum::{
    Json, Router,
    extract::{Path, State},
    http::{HeaderMap, StatusCode, header},
    routing::{get, post},
};
use serde_json::{Value as V, json};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};
use tower_http::services::ServeDir;
use uuid::Uuid;
type Store = Arc<Mutex<HashMap<String, Room>>>;
type ResultJson = Result<Json<V>, StatusCode>;
const BAD: StatusCode = StatusCode::BAD_REQUEST;
const FORBIDDEN: StatusCode = StatusCode::FORBIDDEN;
const NOT_FOUND: StatusCode = StatusCode::NOT_FOUND;
struct Room {
    phase: i64,
    token: String,
    groups: HashMap<i64, V>,
    neurons: HashMap<i64, V>,
    participants: HashMap<String, V>,
    samples: Vec<V>,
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
fn replay(r: &mut Room, g: i64) {
    let mut w = vec![0; 64];
    let mut b = 0;
    let mut count = 0;
    for e in &r.samples {
        if e["group"].as_i64() != Some(g) || e["test"] == true || e["id"].is_null() {
            continue;
        }
        let x = vector(e, "pixels", 0, 1).unwrap();
        let d = correction(g, e["digit"].as_i64().unwrap(), forward(&w, &x, b));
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
async fn create(State(s): State<Store>) -> ResultJson {
    let mut rooms = s.lock().unwrap();
    let code = loop {
        let c = format!("{:06}", rand::random_range(0..1_000_000));
        if !rooms.contains_key(&c) {
            break c;
        }
    };
    let token = id();
    rooms.insert(
        code.clone(),
        Room {
            phase: 1,
            token: token.clone(),
            groups: HashMap::new(),
            neurons: HashMap::new(),
            participants: HashMap::new(),
            samples: vec![],
        },
    );
    Ok(Json(json!({"code":code,"token":token,"id":"teacher"})))
}
async fn state(State(s): State<Store>, Path(c): Path<String>, headers: HeaderMap) -> ResultJson {
    let rooms = s.lock().unwrap();
    let r = rooms.get(&c).ok_or(NOT_FOUND)?;
    let authorized = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .is_some_and(|credential| credential == r.token || r.participants.contains_key(credential));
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
        json!({"phase":r.phase,"groups":r.groups,"neurons":r.neurons,"samples":samples,"participants":r.participants.values().collect::<Vec<_>>()}),
    ))
}
async fn update(
    State(s): State<Store>,
    Path((c, a)): Path<(String, String)>,
    Json(mut d): Json<V>,
) -> ResultJson {
    let mut rooms = s.lock().unwrap();
    let r = rooms.get_mut(&c).ok_or(NOT_FOUND)?;
    let teacher = d["token"].as_str() == Some(r.token.as_str());
    if a == "join" {
        let g = num(&d, "group", 0, 9)?;
        let name = d["name"]
            .as_str()
            .filter(|n| !n.trim().is_empty() && n.chars().count() <= 40)
            .ok_or(BAD)?;
        let i = id();
        r.participants
            .insert(i.clone(), json!({"name":name,"group":g,"phase":r.phase}));
        return Ok(Json(json!({"id":i})));
    }
    if a == "phase" {
        if !teacher {
            return Err(FORBIDDEN);
        }
        r.phase = num(&d, "phase", 1, 6)?;
        return Ok(Json(json!({"ok":true})));
    }
    let p = d["participant"]
        .as_str()
        .and_then(|i| r.participants.get(i));
    if a == "edit-example" {
        let i = r
            .samples
            .iter()
            .position(|e| e["id"].is_string() && e["id"] == d["id"])
            .ok_or(NOT_FOUND)?;
        let g = r.samples[i]["group"].as_i64().ok_or(BAD)?;
        if !teacher && p.and_then(|p| p["group"].as_i64()) != Some(g) {
            return Err(FORBIDDEN);
        }
        if d["delete"] == true {
            r.samples.remove(i);
        } else {
            r.samples[i]["digit"] = json!(num(&d, "digit", 0, 9)?);
        }
        replay(r, g);
        return Ok(Json(json!({"ok":true})));
    }
    let p = p.ok_or(FORBIDDEN)?;
    let g = p["group"].as_i64().ok_or(BAD)?;
    if a == "train" {
        let x = vector(&d, "pixels", 0, 1)?;
        if !x.contains(&1) || r.samples.len() >= 10000 {
            return Err(BAD);
        }
        let digit = num(&d, "digit", 0, 9)?;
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
        r.samples.push(
            json!({"id":id(),"group":g,"digit":digit,"pixels":x,"author":p["name"],"test":false}),
        );
        replay(r, g);
    } else {
        if num(&d, "group", 0, 9)? != g {
            return Err(FORBIDDEN);
        }
        let participant = d["participant"].as_str().unwrap().to_owned();
        let obj = d.as_object_mut().ok_or(BAD)?;
        for k in ["participant", "token", "name"] {
            obj.remove(k);
        }
        match a.as_str() {
            "progress" => {
                let phase = num(&d, "phase", 1, 6)?;
                r.participants.get_mut(&participant).unwrap()["phase"] = json!(phase);
                r.groups.insert(g, d);
            }
            "sample" => {
                vector(&d, "pixels", 0, 1)?;
                num(&d, "digit", 0, 9)?;
                if !d["test"].is_boolean() || r.samples.len() >= 10000 {
                    return Err(BAD);
                }
                r.samples.push(d);
            }
            "neuron" => {
                vector(&d, "weights", -100000, 100000)?;
                num(&d, "bias", -100000, 100000)?;
                r.neurons.insert(g, d);
            }
            _ => return Err(NOT_FOUND),
        }
    }
    Ok(Json(json!({"ok":true})))
}
#[tokio::main]
async fn main() {
    let app = Router::new()
        .route("/api/classes", post(create))
        .route("/api/classes/{code}/state", get(state))
        .route("/api/classes/{code}/{action}", post(update))
        .fallback_service(ServeDir::new("public"))
        .with_state(Store::default());
    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await.unwrap();
    axum::serve(listener, app).await.unwrap();
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rule() {
        assert_eq!(correction(7, 7, 0), 1);
        assert_eq!(correction(7, 2, 1), -1);
        assert_eq!(correction(7, 7, 1), 0);
        assert_eq!(forward(&[2, -1], &[1, 1], 3), 4);
    }
}
