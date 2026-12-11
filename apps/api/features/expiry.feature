@api @retention
Feature: Event expiry through the API
  As the owner of a free-tier service
  I want events to expire after 90 days
  So that old data is deleted and an expired link behaves as a missing one

  Background:
    Given "Ana" has created the event "Navidad" with participants "Ana, Beto, Carla"

  Scenario: The event is still available at 89 days
    Given 89 days have passed
    When "Beto" opens the event "Navidad"
    Then the response is 200

  Scenario: The event no longer exists at 90 days
    Given 90 days have passed
    When "Beto" opens the event "Navidad"
    Then the response is 404 with the error "NOT_FOUND"
    And "Ana" sees no created events
