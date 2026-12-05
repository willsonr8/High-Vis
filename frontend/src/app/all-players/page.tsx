"use client"
import React from "react";
import NavBar from "@/components/NavBar";
import AllPlayersPage from "@/components/all_players/AllPlayersPage";

const AllPlayers: React.FC = () => (
    <div className={"all-container"}>
        <NavBar/>
        <div className={"all-players-page-container text-body"}>
            <AllPlayersPage/>
        </div>
    </div>
);

export default AllPlayers;
