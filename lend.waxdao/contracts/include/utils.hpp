#pragma once

namespace utils {
    template<typename T>
    bool has_duplicates(const std::vector<T>& values){
        std::set<T> value_set( values.begin(), values.end() );
        return value_set.size() != values.size();      
    }  
}