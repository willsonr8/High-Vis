import json

from flask import Blueprint, Response, jsonify

import backend.server.transformer as tf
import backend.server.all_players as all_players
# from ..app import cache

player_bp = Blueprint('player', __name__)

############################## TEST ROUTES ##############################

@player_bp.route('/player_id/JohnDoe', methods=['GET'])
def get_johndoe():
    return jsonify({"player_name": "JohnDoe"})


@player_bp.route('/test', methods=['GET'])
def test():
    return "Test Passed"

############################## PLAYER ROUTES ##############################

@player_bp.route('/all_players/<season>', methods=['GET'])
def get_all_players_season(season):
    # regular season totals for the All Players page, ranked by PPR points
    return _all_players_response(lambda: all_players.get_season(season))

@player_bp.route('/all_players/<season>/week/<week>', methods=['GET'])
def get_all_players_week(season, week):
    # one week for the All Players page: actual stats for finished games, projections for the rest
    return _all_players_response(lambda: all_players.get_week(season, week))

def _all_players_response(build):
    try:
        data = build()
    except all_players.InvalidRequest:
        return jsonify({"players": [], "error": "not_found"}), 404
    except all_players.UpstreamUnavailable as e:
        print(f"all players: upstream unavailable: {e}")
        return jsonify({"players": [], "error": "upstream_unavailable"}), 502
    # compact separators: a season is ~600 rows, and debug-mode jsonify pretty-prints
    return Response(json.dumps(data, separators=(",", ":"), ensure_ascii=False), mimetype="application/json")

@player_bp.route('/search_index', methods=['GET'])
def get_player_search_index():
    # slim alphabetical list used by the frontend search dropdown. clients filter locally per keystroke,
    # so this is fetched at most once per browser per day.
    index = tf.get_player_search_index()
    # compact separators: debug-mode jsonify pretty-prints, which roughly doubles this payload.
    response = Response(json.dumps(index, separators=(",", ":"), ensure_ascii=False), mimetype="application/json")
    if index:  # never let the browser cache an empty list caused by an upstream failure
        response.headers["Cache-Control"] = "public, max-age=86400"
    return response

@player_bp.route('/name/<player_name>', methods=['GET'])
# this should probably return basic player info and return id. id should be used for all other requests. if possible, route to player_id endpoint
def get_player_by_name(player_name):
    # legacy links only (search now links by id). same statuses as the id route.
    try:
        player = tf.get_player_by_name_transformed(player_name)
    except Exception as e:
        print(f"player name {player_name!r}: lookup failed: {e}")
        return jsonify({"player": None, "error": "upstream_unavailable"}), 502
    if not player or not player.get("playerId"):
        return jsonify({"player": None, "error": "not_found"}), 404
    return jsonify({"player": player})

@player_bp.route('/id/<player_id>', methods=['GET'])
# return all player information available
def get_player_by_id(player_id):
    # explicit statuses so the frontend can tell "no such player" (404) from "try again later" (502)
    try:
        player = tf.get_player_by_id_transformed(player_id)
    except tf.PlayerNotFound:
        return jsonify({"player": None, "error": "not_found"}), 404
    except tf.UpstreamUnavailable as e:
        print(f"player {player_id}: upstream unavailable: {e}")
        return jsonify({"player": None, "error": "upstream_unavailable"}), 502
    return jsonify({"player": player})

@player_bp.route('/id/<player_id>/player_stats/<year>', methods=['GET'])
def get_player_game_stats(player_id, year):
    # reject bad ids and years before any (paid) upstream call
    if not tf.is_valid_player_id(player_id) or not str(year).isdigit():
        return jsonify({"games": [], "error": "not_found"}), 404
    player_stats = tf.get_player_game_stats_transformed(player_id, year)
    return jsonify(player_stats)

