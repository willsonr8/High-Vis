import React from 'react';
import Link from "next/link";
import {ExclamationTriangleIcon, HomeIcon} from "@heroicons/react/24/outline";
import NavBar from "@/components/NavBar";
import EmptyState from "@/components/shared/EmptyState";

const ErrorPage: React.FC = () => {
    return (
        <div className="all-container">
            <NavBar/>
            <EmptyState
                variant="page"
                tone="warning"
                icon={ExclamationTriangleIcon}
                title="Something went wrong"
                message="We couldn't load this page. Please try again in a moment."
            >
                <Link href="/" className="empty-state__button empty-state__button--ghost">
                    <HomeIcon aria-hidden="true"/>Back to home
                </Link>
            </EmptyState>
        </div>
    );
};

export default ErrorPage;
